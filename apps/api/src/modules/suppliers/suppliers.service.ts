import type { FastifyInstance } from 'fastify'
import { getIO } from '../../plugins/socket.plugin.js'

export async function listSuppliers(app: FastifyInstance) {
  return app.prisma.supplier.findMany({ orderBy: { name: 'asc' } })
}

export async function getSupplier(app: FastifyInstance, id: string) {
  const s = await app.prisma.supplier.findUnique({ where: { id } })
  if (!s) throw Object.assign(new Error('Supplier not found'), { statusCode: 404 })
  return s
}

export async function createSupplier(app: FastifyInstance, data: {
  name: string; phone?: string; address?: string; paymentTerms?: number; notes?: string
}) {
  return app.prisma.supplier.create({ data: { ...data, paymentTerms: data.paymentTerms ?? 0 } })
}

export async function updateSupplier(app: FastifyInstance, id: string, data: {
  name?: string; phone?: string; address?: string; paymentTerms?: number; notes?: string
}) {
  return app.prisma.supplier.update({ where: { id }, data })
}

// ── Purchase Orders ───────────────────────────────────────────────────────────

export async function listPOs(app: FastifyInstance, supplierId?: string) {
  return app.prisma.purchaseOrder.findMany({
    where: supplierId ? { supplierId } : undefined,
    include: { supplier: { select: { name: true } }, items: { include: { product: { select: { name: true, unit: true } } } } },
    orderBy: { createdAt: 'desc' },
  })
}

export async function createPO(app: FastifyInstance, data: {
  supplierId: string
  items: Array<{ productId: string; expectedQty: number; expectedPrice: number }>
  expectedDelivery?: string
  notes?: string
}, userId: string) {
  const poNumber = `PO-${Date.now()}`
  return app.prisma.purchaseOrder.create({
    data: {
      supplierId: data.supplierId,
      poNumber,
      status: 'DRAFT',
      expectedDelivery: data.expectedDelivery ? new Date(data.expectedDelivery) : null,
      notes: data.notes ?? null,
      createdBy: userId,
      items: {
        create: data.items.map((i) => ({
          productId: i.productId,
          expectedQty: i.expectedQty,
          expectedPrice: i.expectedPrice,
        })),
      },
    },
    include: { items: true },
  })
}

export async function updatePOStatus(app: FastifyInstance, id: string, status: 'ORDERED' | 'CANCELLED') {
  const po = await app.prisma.purchaseOrder.findUnique({ where: { id } })
  if (!po) throw Object.assign(new Error('PO not found'), { statusCode: 404 })
  if (po.status === 'RECEIVED') throw Object.assign(new Error('PO already received'), { statusCode: 409 })
  return app.prisma.purchaseOrder.update({ where: { id }, data: { status: status as any } })
}

// ── Receive Goods ─────────────────────────────────────────────────────────────

export async function receiveGoods(app: FastifyInstance, poId: string, userId: string, items: Array<{
  poItemId: string; receivedQty: number; actualPrice: number; batchNumber?: string; expiryDate?: string
}>) {
  const po = await app.prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: { include: { product: true } } },
  })
  if (!po) throw Object.assign(new Error('PO not found'), { statusCode: 404 })
  if (po.status === 'CANCELLED') throw Object.assign(new Error('PO cancelled'), { statusCode: 409 })

  const priceAlerts: Array<{ productName: string; expected: number; actual: number; pct: number }> = []

  await app.prisma.$transaction(async (tx) => {
    for (const item of items) {
      const poItem = po.items.find((pi) => pi.id === item.poItemId)
      if (!poItem) continue

      // Price discrepancy check (>5% vs expected)
      const expected = Number(poItem.expectedPrice)
      const actual = item.actualPrice
      const pct = expected > 0 ? Math.abs((actual - expected) / expected) * 100 : 0
      if (pct > 5) {
        priceAlerts.push({ productName: poItem.product.name, expected, actual, pct })
      }

      await tx.purchaseBatch.create({
        data: {
          productId: poItem.productId,
          poItemId: item.poItemId,
          supplierId: po.supplierId,
          purchasePrice: item.actualPrice,
          quantity: item.receivedQty,
          remainingQty: item.receivedQty,
          batchNumber: item.batchNumber ?? null,
          expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
        },
      })

      await tx.stockMovement.create({
        data: {
          productId: poItem.productId,
          type: 'PURCHASE' as any,
          qtyChange: item.receivedQty,
          referenceId: poId,
          referenceType: 'purchase_order',
          createdBy: userId,
        },
      })

      await tx.purchaseOrderItem.update({
        where: { id: item.poItemId },
        data: { receivedQty: { increment: item.receivedQty }, actualPrice: item.actualPrice },
      })
    }

    await tx.purchaseOrder.update({ where: { id: poId }, data: { status: 'RECEIVED' } })
  })

  // Emit price-change alerts to owner
  for (const alert of priceAlerts) {
    try {
      getIO().to('owner-room').emit('inventory:price_change', alert)
    } catch { /* socket may not be initialized */ }
  }

  return { ok: true, priceAlerts }
}
