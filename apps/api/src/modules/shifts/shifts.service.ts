import type { FastifyInstance } from 'fastify'
import type { OpenShiftInput, CloseShiftInput } from '@warku/shared'
import { PaymentMethod } from '@prisma/client'

export async function getCurrentShift(app: FastifyInstance) {
  return app.prisma.shift.findFirst({
    where: { status: 'OPEN' },
    include: { kasir: { select: { id: true, name: true } } },
  })
}

export async function openShift(app: FastifyInstance, data: OpenShiftInput, kasirId: string) {
  const existing = await getCurrentShift(app)
  if (existing) {
    throw Object.assign(new Error('A shift is already open'), { statusCode: 409 })
  }

  return app.prisma.shift.create({
    data: {
      kasirId,
      openingCash: data.openingCash,
      status: 'OPEN',
    },
    include: { kasir: { select: { id: true, name: true } } },
  })
}

export async function closeShift(app: FastifyInstance, shiftId: string, data: CloseShiftInput) {
  const shift = await app.prisma.shift.findFirst({ where: { id: shiftId, status: 'OPEN' } })
  if (!shift) throw Object.assign(new Error('Shift not found or already closed'), { statusCode: 404 })

  // Block close if any HELD transaction exists in this shift
  const heldCount = await app.prisma.transaction.count({
    where: { shiftId, status: 'HELD' },
  })
  if (heldCount > 0) {
    throw Object.assign(
      new Error('Cannot close shift: there are held transactions'),
      { statusCode: 409 }
    )
  }

  // Calculate expected cash
  const cashTxs = await app.prisma.transaction.findMany({
    where: { shiftId, status: 'COMPLETED', paymentMethod: PaymentMethod.CASH },
    select: { total: true, discountAmount: true },
  })
  const cashVoids = await app.prisma.transaction.findMany({
    where: { shiftId, status: 'VOIDED', paymentMethod: PaymentMethod.CASH },
    select: { total: true },
  })

  const totalCashSales = cashTxs.reduce((sum, t) => sum + Number(t.total), 0)
  const totalCashVoids = cashVoids.reduce((sum, t) => sum + Number(t.total), 0)
  const expectedCash = Number(shift.openingCash) + totalCashSales - totalCashVoids
  const discrepancy = data.closingCashCounted - expectedCash

  return app.prisma.shift.update({
    where: { id: shiftId },
    data: {
      status: 'CLOSED',
      closingCashCounted: data.closingCashCounted,
      expectedCash,
      discrepancy,
      closedAt: new Date(),
    },
  })
}

export async function getShiftReport(app: FastifyInstance, shiftId: string) {
  const shift = await app.prisma.shift.findUnique({
    where: { id: shiftId },
    include: { kasir: { select: { id: true, name: true } } },
  })
  if (!shift) throw Object.assign(new Error('Shift not found'), { statusCode: 404 })

  const transactions = await app.prisma.transaction.findMany({
    where: { shiftId },
    include: { items: { select: { subtotal: true, hppPrice: true, qty: true } } },
  })

  const completed = transactions.filter((t) => t.status === 'COMPLETED')
  const voided = transactions.filter((t) => t.status === 'VOIDED')

  const byMethod: Record<string, number> = {}
  for (const t of completed) {
    byMethod[t.paymentMethod] = (byMethod[t.paymentMethod] ?? 0) + Number(t.total)
  }

  const totalRevenue = completed.reduce((s, t) => s + Number(t.total), 0)
  const totalCogs = completed.reduce(
    (s, t) => s + t.items.reduce((is, i) => is + Number(i.hppPrice) * Number(i.qty), 0),
    0
  )
  const totalDiscounts = completed.reduce((s, t) => s + Number(t.discountAmount), 0)
  const totalVoided = voided.reduce((s, t) => s + Number(t.total), 0)

  return {
    shift,
    summary: {
      transactionCount: completed.length,
      voidCount: voided.length,
      totalRevenue,
      totalCogs,
      grossProfit: totalRevenue - totalCogs,
      totalDiscounts,
      totalVoided,
      byMethod,
      openingCash: Number(shift.openingCash),
      expectedCash: shift.expectedCash ? Number(shift.expectedCash) : null,
      closingCashCounted: shift.closingCashCounted ? Number(shift.closingCashCounted) : null,
      discrepancy: shift.discrepancy ? Number(shift.discrepancy) : null,
    },
  }
}
