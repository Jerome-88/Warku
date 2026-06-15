import type { FastifyInstance } from 'fastify'
import type { CreateBatchInput, OpnameInput } from '@warku/shared'
import { getStock } from '../products/products.service.js'
import { getIO } from '../../plugins/socket.plugin.js'

// ── Batch entry ───────────────────────────────────────────────────────────────

export async function createBatch(app: FastifyInstance, data: CreateBatchInput, userId: string) {
  const product = await app.prisma.product.findFirst({
    where: { id: data.productId, isActive: true },
    include: {
      batches: {
        where: { remainingQty: { gt: 0 } },
        orderBy: { receivedAt: 'desc' },
        take: 1,
      },
    },
  })
  if (!product) throw Object.assign(new Error('Product not found'), { statusCode: 404 })

  const result = await app.prisma.$transaction(async (tx) => {
    const batch = await tx.purchaseBatch.create({
      data: {
        productId: data.productId,
        supplierId: data.supplierId ?? null,
        purchasePrice: data.purchasePrice,
        quantity: data.quantity,
        remainingQty: data.quantity,
        expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
        batchNumber: data.batchNumber ?? null,
      },
    })

    await tx.stockMovement.create({
      data: {
        productId: data.productId,
        batchId: batch.id,
        type: 'PURCHASE',
        qtyChange: data.quantity,
        referenceId: batch.id,
        referenceType: 'purchase_batch',
        createdBy: userId,
      },
    })

    return batch
  })

  // Dynamic pricing alert: if new batch price differs >5% from previous batch
  const lastBatch = product.batches[0]
  if (lastBatch) {
    const lastPrice = Number(lastBatch.purchasePrice)
    const newPrice = data.purchasePrice
    const changePct = Math.abs((newPrice - lastPrice) / lastPrice) * 100

    if (changePct > 5) {
      await app.prisma.notification.create({
        data: {
          type: 'PRICE_CHANGE',
          referenceId: result.id,
          referenceType: 'purchase_batch',
          message: `Harga beli ${product.name} berubah dari Rp ${lastPrice.toLocaleString('id')} → Rp ${newPrice.toLocaleString('id')} (${changePct.toFixed(1)}%). Update harga jual?`,
          targetRole: 'OWNER',
        },
      })

      try {
        getIO().to('owner-room').emit('notification:new', {
          type: 'PRICE_CHANGE',
          message: `Harga beli ${product.name} berubah ${changePct.toFixed(1)}%`,
        })
      } catch {
        // socket may not be initialized in tests
      }
    }
  }

  return result
}

// ── Movements log ─────────────────────────────────────────────────────────────

export async function getMovements(
  app: FastifyInstance,
  query: { product_id?: string; type?: string; from?: string; to?: string; page: number; limit: number }
) {
  const { product_id, type, from, to, page, limit } = query
  const skip = (page - 1) * limit

  const where: Record<string, unknown> = {}
  if (product_id) where['productId'] = product_id
  if (type) where['type'] = type
  if (from || to) {
    where['createdAt'] = {
      ...(from && { gte: new Date(from) }),
      ...(to && { lte: new Date(to + 'T23:59:59Z') }),
    }
  }

  const [movements, total] = await Promise.all([
    app.prisma.stockMovement.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, unit: true } },
        batch: { select: { id: true, purchasePrice: true, batchNumber: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    app.prisma.stockMovement.count({ where }),
  ])

  return { items: movements, total, page, limit }
}

// ── Alerts ────────────────────────────────────────────────────────────────────

export async function getAlerts(app: FastifyInstance) {
  const products = await app.prisma.product.findMany({
    where: { isActive: true, minStock: { gt: 0 } },
    select: { id: true, name: true, unit: true, minStock: true },
  })

  const productIds = products.map((p) => p.id)
  const stockRows = await app.prisma.stockMovement.groupBy({
    by: ['productId'],
    where: { productId: { in: productIds } },
    _sum: { qtyChange: true },
  })
  const stockMap: Record<string, number> = {}
  for (const row of stockRows) {
    stockMap[row.productId] = Number(row._sum.qtyChange ?? 0)
  }

  const lowStock = products
    .map((p) => ({ ...p, currentStock: stockMap[p.id] ?? 0, minStock: Number(p.minStock) }))
    .filter((p) => p.currentStock <= p.minStock)
    .map((p) => ({
      productId: p.id,
      productName: p.name,
      unit: p.unit,
      currentStock: p.currentStock,
      minStock: p.minStock,
      status: p.currentStock === 0 ? 'EMPTY' : 'LOW',
    }))

  // Expiry: batches within 30 days (dashboard shows ≤30; alert badge shows ≤7)
  const soon = new Date()
  soon.setDate(soon.getDate() + 30)

  const expiringBatches = await app.prisma.purchaseBatch.findMany({
    where: {
      remainingQty: { gt: 0 },
      expiryDate: { lte: soon },
    },
    include: { product: { select: { id: true, name: true, unit: true } } },
    orderBy: { expiryDate: 'asc' },
  })

  const expiry = expiringBatches.map((b) => {
    const daysLeft = Math.ceil(
      (b.expiryDate!.getTime() - Date.now()) / (1000 * 60 * 60 * 24)
    )
    return {
      batchId: b.id,
      productId: b.product.id,
      productName: b.product.name,
      unit: b.product.unit,
      expiryDate: b.expiryDate,
      daysLeft,
      remainingQty: Number(b.remainingQty),
      isCritical: daysLeft <= 7,
    }
  })

  return { lowStock, expiry }
}

// ── Stock opname ──────────────────────────────────────────────────────────────

export async function processOpname(app: FastifyInstance, input: OpnameInput, userId: string) {
  const results = []

  for (const item of input.items) {
    const currentStock = await getStock(app, item.productId)
    const discrepancy = item.physicalCount - currentStock

    if (discrepancy !== 0) {
      await app.prisma.$transaction(async (tx) => {
        // Find the most recent batch with remaining qty to attach adjustment
        const latestBatch = await tx.purchaseBatch.findFirst({
          where: { productId: item.productId, remainingQty: { gt: 0 } },
          orderBy: { receivedAt: 'desc' },
        })

        await tx.stockMovement.create({
          data: {
            productId: item.productId,
            batchId: latestBatch?.id ?? null,
            type: 'OPNAME',
            qtyChange: discrepancy,
            referenceType: 'opname',
            notes: item.notes ?? `Opname: system ${currentStock} → physical ${item.physicalCount}`,
            createdBy: userId,
          },
        })

        // Adjust batch remainingQty if we have one
        if (latestBatch) {
          const newRemaining = Math.max(0, Number(latestBatch.remainingQty) + discrepancy)
          await tx.purchaseBatch.update({
            where: { id: latestBatch.id },
            data: { remainingQty: newRemaining },
          })
        }
      })
    }

    results.push({ productId: item.productId, before: currentStock, after: item.physicalCount, discrepancy })
  }

  return results
}
