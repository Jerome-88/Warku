import { Prisma } from '@prisma/client'
import prisma from '../../lib/prisma.js'
import { calculateFIFO } from '../../services/fifo.service.js'

export async function listWAOrders(status?: string) {
  return prisma.wAOrder.findMany({
    where: status ? { status: status as 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED' } : undefined,
    orderBy: { createdAt: 'desc' },
    take: 100,
  })
}

export async function approveWAOrder(orderId: string, approverId: string, shiftId: string) {
  const order = await prisma.wAOrder.findUnique({ where: { id: orderId } })
  if (!order) throw new Error('WA_ORDER_NOT_FOUND')
  if (order.status !== 'PENDING_APPROVAL') throw new Error('WA_ORDER_NOT_PENDING')

  const items = order.itemsSnapshot as Array<{
    productId: string
    qty: number
    unitPrice: number
  }>

  const result = await prisma.$transaction(
    async (tx) => {
      const shift = await tx.shift.findFirst({ where: { id: shiftId, status: 'OPEN' } })
      if (!shift) throw new Error('NO_OPEN_SHIFT')

      const subtotal = items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0)
      const total = subtotal

      const transaction = await tx.transaction.create({
        data: {
          shiftId,
          kasirId: approverId,
          waOrderId: orderId,
          customerId: order.customerId ?? null,
          paymentMethod: 'TRANSFER',
          status: 'COMPLETED',
          subtotal,
          discountAmount: 0,
          total,
        },
      })

      const cartItems = items.map((i) => ({
        productId: i.productId,
        qty: i.qty,
        unitPrice: i.unitPrice,
      }))

      const { transactionItemData, stockMovementData, batchUpdates } =
        await calculateFIFO(tx, cartItems, transaction.id, approverId)

      for (const u of batchUpdates) {
        await tx.purchaseBatch.update({
          where: { id: u.id },
          data: { remainingQty: { decrement: u.decrement } },
        })
      }

      await tx.transactionItem.createMany({ data: transactionItemData })
      await tx.stockMovement.createMany({ data: stockMovementData as any })

      await tx.wAOrder.update({
        where: { id: orderId },
        data: { status: 'APPROVED', approvedBy: approverId },
      })

      return transaction
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  )

  return result
}

export async function rejectWAOrder(orderId: string, reason: string) {
  const order = await prisma.wAOrder.findUnique({ where: { id: orderId } })
  if (!order) throw new Error('WA_ORDER_NOT_FOUND')
  if (order.status !== 'PENDING_APPROVAL') throw new Error('WA_ORDER_NOT_PENDING')

  return prisma.wAOrder.update({
    where: { id: orderId },
    data: { status: 'REJECTED', rejectedReason: reason },
  })
}
