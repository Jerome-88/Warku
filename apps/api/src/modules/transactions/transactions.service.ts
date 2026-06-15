import { Prisma, PaymentMethod, PricingTier } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import type { CreateTransactionInput, VoidTransactionInput } from '@warku/shared'
import { calculateFIFO } from '../../services/fifo.service.js'
import { verifyOwnerPin } from '../auth/auth.service.js'
import { addLoyaltyPoints } from '../customers/customers.service.js'
import { createQRIS } from '../../services/midtrans.service.js'
import { getIO } from '../../plugins/socket.plugin.js'

const CASHFLOW_CAT: Record<string, string> = {
  CASH: 'SALES_CASH',
  TRANSFER: 'SALES_TRANSFER',
  QRIS: 'SALES_QRIS',
}

export async function createTransaction(
  app: FastifyInstance,
  data: CreateTransactionInput,
  kasirId: string
) {
  const shift = await app.prisma.shift.findFirst({
    where: { id: data.shiftId, status: 'OPEN' },
  })
  if (!shift) throw Object.assign(new Error('No open shift'), { statusCode: 409 })

  // Track which items have price overrides (PIN-verified on frontend)
  const overrideMap: Record<string, number> = {}

  const resolvedItems = await Promise.all(
    data.items.map(async (item) => {
      if (item.overridePrice !== undefined) {
        overrideMap[item.productId] = item.unitPrice // original price for log
        return {
          productId: item.productId,
          qty: item.qty,
          unitPrice: item.overridePrice,
          discountAmount: item.discountAmount ?? 0,
        }
      }
      const price = await resolvePricingTier(app, item.productId, data.pricingTier, item.qty)
      return {
        productId: item.productId,
        qty: item.qty,
        unitPrice: price ?? item.unitPrice,
        discountAmount: item.discountAmount ?? 0,
      }
    })
  )

  const subtotal = resolvedItems.reduce((s, i) => s + i.unitPrice * i.qty, 0)
  const redeemPoints = data.redeemPoints ?? 0
  const pointsDiscount = redeemPoints * 100
  const discountAmount = (data.discountAmount ?? 0) + pointsDiscount
  const total = subtotal - discountAmount

  // QRIS: create Midtrans order and return QR token
  if (data.paymentMethod === 'QRIS') {
    const midtransOrderId = `warku-${Date.now()}`
    const qris = await createQRIS({ orderId: midtransOrderId, amount: total })
    const tx = await app.prisma.transaction.create({
      data: {
        shiftId: data.shiftId,
        kasirId,
        customerId: data.customerId ?? null,
        waOrderId: data.waOrderId ?? null,
        status: 'HELD',
        pricingTier: data.pricingTier as PricingTier,
        subtotal,
        discountAmount,
        total,
        paymentMethod: PaymentMethod.QRIS,
        midtransOrderId,
        notes: data.notes ?? null,
      },
    })
    return {
      transaction: tx,
      qris: { token: qris.token, redirectUrl: qris.redirectUrl, orderId: midtransOrderId },
      status: 'AWAITING_PAYMENT',
    }
  }

  // Cash / Transfer / Kasbon: finalize immediately with FIFO
  const result = await app.prisma.$transaction(
    async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          shiftId: data.shiftId,
          kasirId,
          customerId: data.customerId ?? null,
          waOrderId: data.waOrderId ?? null,
          status: 'COMPLETED',
          pricingTier: data.pricingTier as PricingTier,
          subtotal,
          discountAmount,
          total,
          paymentMethod: data.paymentMethod as PaymentMethod,
          cashTendered: data.cashTendered ?? null,
          changeAmount: data.cashTendered != null ? data.cashTendered - total : null,
          notes: data.notes ?? null,
        },
      })

      const { transactionItemData, stockMovementData, batchUpdates } = await calculateFIFO(
        tx,
        resolvedItems,
        transaction.id,
        kasirId
      )

      for (const u of batchUpdates) {
        await tx.purchaseBatch.update({
          where: { id: u.id },
          data: { remainingQty: { decrement: u.decrement } },
        })
      }

      await tx.transactionItem.createMany({ data: transactionItemData })
      await tx.stockMovement.createMany({ data: stockMovementData as any })

      if (redeemPoints > 0 && data.customerId) {
        const customer = await tx.customer.findUnique({
          where: { id: data.customerId },
          select: { loyaltyPoints: true },
        })
        if (!customer || customer.loyaltyPoints < redeemPoints) {
          throw Object.assign(new Error('INSUFFICIENT_POINTS'), { statusCode: 422 })
        }
        await tx.customer.update({
          where: { id: data.customerId },
          data: { loyaltyPoints: { decrement: redeemPoints } },
        })
      }

      return transaction
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )

  // Post-commit side effects (fire-and-forget)

  if (data.customerId) {
    addLoyaltyPoints(app, data.customerId, Number(result.total)).catch(() => {})
  }

  // Log price overrides to activity_logs
  for (const [productId, originalPrice] of Object.entries(overrideMap)) {
    const overrideItem = resolvedItems.find((i) => i.productId === productId)
    app.prisma.activityLog.create({
      data: {
        userId: kasirId,
        actionType: 'PRICE_OVERRIDE',
        resourceType: 'transaction_item',
        resourceId: result.id,
        metadata: {
          productId,
          overridePrice: overrideItem?.unitPrice,
          originalPrice,
          transactionId: result.id,
        },
      },
    }).catch(() => {})
  }

  // Auto-create CashFlow for non-KASBON payments
  const cashflowCat = CASHFLOW_CAT[data.paymentMethod]
  if (cashflowCat) {
    app.prisma.cashFlow.create({
      data: {
        type: 'IN',
        category: cashflowCat as any,
        amount: Number(result.total),
        referenceId: result.id,
        referenceType: 'transaction',
        flowDate: new Date(),
        createdBy: kasirId,
      },
    }).catch(() => {})
  }

  checkLowStockAfterSale(app, data.items.map((i) => i.productId)).catch(() => {})

  try {
    getIO().to('owner-room').emit('shift:transaction', {
      transactionId: result.id,
      total: Number(result.total),
      paymentMethod: result.paymentMethod,
    })
  } catch { /* socket may not be initialized in tests */ }

  return { transaction: result, status: 'COMPLETED' }
}

export async function finalizeQRISTransaction(
  app: FastifyInstance,
  midtransOrderId: string
) {
  const heldTx = await app.prisma.transaction.findFirst({
    where: { midtransOrderId, status: 'HELD' },
    include: { shift: true },
  })
  if (!heldTx) return null

  await app.prisma.transaction.update({
    where: { id: heldTx.id },
    data: { status: 'COMPLETED' },
  })

  // Create QRIS cashflow on confirmation
  app.prisma.cashFlow.create({
    data: {
      type: 'IN',
      category: 'SALES_QRIS' as any,
      amount: Number(heldTx.total),
      referenceId: heldTx.id,
      referenceType: 'transaction',
      flowDate: new Date(),
    },
  }).catch(() => {})

  return heldTx
}

export async function voidTransaction(
  app: FastifyInstance,
  transactionId: string,
  data: VoidTransactionInput,
  userId: string
) {
  const transaction = await app.prisma.transaction.findFirst({
    where: { id: transactionId, status: 'COMPLETED' },
    include: { shift: true, items: true },
  })
  if (!transaction) {
    throw Object.assign(new Error('Transaction not found or not voidable'), { statusCode: 404 })
  }

  if (transaction.shift.status !== 'OPEN') {
    throw Object.assign(new Error('Void requires an open shift'), { statusCode: 409 })
  }

  const currentShift = await app.prisma.shift.findFirst({ where: { status: 'OPEN' } })
  if (!currentShift || currentShift.id !== transaction.shiftId) {
    throw Object.assign(new Error('Void only allowed within the same shift'), { statusCode: 409 })
  }

  const pinValid = await verifyOwnerPin(app, userId, data.ownerPin)
  if (!pinValid) {
    throw Object.assign(new Error('Invalid owner PIN'), { statusCode: 401 })
  }

  await app.prisma.$transaction(
    async (tx) => {
      await tx.transaction.update({
        where: { id: transactionId },
        data: { status: 'VOIDED', voidedAt: new Date(), voidedBy: userId },
      })

      for (const item of transaction.items) {
        if (item.batchId) {
          await tx.purchaseBatch.update({
            where: { id: item.batchId },
            data: { remainingQty: { increment: Number(item.qty) } },
          })
        }
        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            batchId: item.batchId ?? null,
            type: 'VOID_REVERSAL',
            qtyChange: Number(item.qty),
            referenceId: transactionId,
            referenceType: 'transaction',
            notes: data.reason,
            createdBy: userId,
          },
        })
      }
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )

  // Create CashFlow reversal for non-KASBON transactions
  if (CASHFLOW_CAT[transaction.paymentMethod]) {
    app.prisma.cashFlow.create({
      data: {
        type: 'OUT',
        category: 'VOID_REVERSAL' as any,
        amount: Number(transaction.total),
        referenceId: transactionId,
        referenceType: 'transaction',
        notes: data.reason,
        flowDate: new Date(),
        createdBy: userId,
      },
    }).catch(() => {})
  }
}

export async function getTransaction(app: FastifyInstance, transactionId: string) {
  const tx = await app.prisma.transaction.findUnique({
    where: { id: transactionId },
    include: {
      items: {
        include: { product: { select: { id: true, name: true, unit: true } } },
      },
      kasir: { select: { id: true, name: true } },
      customer: { select: { id: true, name: true, phone: true } },
    },
  })
  if (!tx) throw Object.assign(new Error('Transaction not found'), { statusCode: 404 })
  return tx
}

// ── Helpers ───────────────────────────────────────────────────────────────────

async function resolvePricingTier(
  app: FastifyInstance,
  productId: string,
  tier: string,
  qty: number
): Promise<number | null> {
  const price = await app.prisma.productPrice.findFirst({
    where: {
      productId,
      tier: tier as PricingTier,
      isActive: true,
      minQty: { lte: qty },
    },
    orderBy: { minQty: 'desc' },
  })

  if (price) return Number(price.price)

  if (tier !== 'RETAIL') {
    const retail = await app.prisma.productPrice.findFirst({
      where: { productId, tier: 'RETAIL', isActive: true, minQty: { lte: qty } },
      orderBy: { minQty: 'desc' },
    })
    return retail ? Number(retail.price) : null
  }

  return null
}

async function checkLowStockAfterSale(app: FastifyInstance, productIds: string[]) {
  for (const productId of productIds) {
    const product = await app.prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, name: true, minStock: true },
    })
    if (!product || Number(product.minStock) === 0) continue

    const result = await app.prisma.stockMovement.aggregate({
      where: { productId },
      _sum: { qtyChange: true },
    })
    const currentStock = Number(result._sum.qtyChange ?? 0)

    if (currentStock <= Number(product.minStock)) {
      const existing = await app.prisma.notification.findFirst({
        where: { type: 'LOW_STOCK', referenceId: productId, isRead: false },
      })
      if (!existing) {
        await app.prisma.notification.create({
          data: {
            type: 'LOW_STOCK',
            referenceId: productId,
            referenceType: 'product',
            message: `Stok ${product.name} menipis (${currentStock} tersisa)`,
            targetRole: 'OWNER',
          },
        })
        try {
          getIO().to('owner-room').emit('alert:low_stock', {
            productId,
            productName: product.name,
            currentStock,
            minStock: Number(product.minStock),
          })
        } catch { /* ignore */ }
      }
    }
  }
}
