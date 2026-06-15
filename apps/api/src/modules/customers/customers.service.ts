import type { FastifyInstance } from 'fastify'

export async function listCustomers(app: FastifyInstance, q?: string) {
  return app.prisma.customer.findMany({
    where: q ? { name: { contains: q, mode: 'insensitive' } } : undefined,
    orderBy: { name: 'asc' },
  })
}

export async function getCustomer(app: FastifyInstance, id: string) {
  const c = await app.prisma.customer.findUnique({
    where: { id },
    include: {
      credits: { orderBy: { createdAt: 'desc' }, take: 50 },
      transactions: {
        orderBy: { createdAt: 'desc' },
        take: 20,
        select: { id: true, total: true, paymentMethod: true, createdAt: true, status: true },
      },
    },
  })
  if (!c) throw Object.assign(new Error('Customer not found'), { statusCode: 404 })
  return c
}

export async function createCustomer(app: FastifyInstance, data: {
  name: string; phone?: string; address?: string; customerType?: string; notes?: string
}) {
  return app.prisma.customer.create({ data: { ...data, customerType: (data.customerType ?? 'RETAIL') as any } })
}

export async function updateCustomer(app: FastifyInstance, id: string, data: {
  name?: string; phone?: string; address?: string; notes?: string; isActive?: boolean
}) {
  return app.prisma.customer.update({ where: { id }, data })
}

// ── Kasbon ────────────────────────────────────────────────────────────────────

export async function getKasbonBalance(app: FastifyInstance, customerId: string) {
  const agg = await app.prisma.customerCredit.aggregate({
    where: { customerId },
    _sum: { amount: true },
  })
  return Number(agg._sum.amount ?? 0)
}

export async function recordKasbonPayment(app: FastifyInstance, customerId: string, amount: number, notes?: string) {
  if (amount <= 0) throw Object.assign(new Error('Amount must be positive'), { statusCode: 400 })
  const balance = await getKasbonBalance(app, customerId)
  if (amount > balance) throw Object.assign(new Error('Payment exceeds balance'), { statusCode: 422 })

  // Credit entry (positive = reduces debt)
  return app.prisma.customerCredit.create({
    data: { customerId, type: 'PAYMENT', amount: -amount, notes: notes ?? 'Pembayaran kasbon' },
  })
}

export async function recordKasbonDebt(app: FastifyInstance, customerId: string, transactionId: string, amount: number) {
  return app.prisma.customerCredit.create({
    data: { customerId, transactionId, type: 'DEBT', amount, notes: 'Kasbon penjualan' },
  })
}

// ── Loyalty Points ─────────────────────────────────────────────────────────────
// 1 point per Rp 1.000 spent (integer division)

export async function addLoyaltyPoints(app: FastifyInstance, customerId: string, totalAmount: number) {
  const points = Math.floor(totalAmount / 1000)
  if (points <= 0) return
  await app.prisma.customer.update({
    where: { id: customerId },
    data: { loyaltyPoints: { increment: points } },
  })
  return points
}

export async function redeemLoyaltyPoints(app: FastifyInstance, customerId: string, points: number) {
  const customer = await app.prisma.customer.findUnique({ where: { id: customerId } })
  if (!customer) throw Object.assign(new Error('Customer not found'), { statusCode: 404 })
  if (customer.loyaltyPoints < points) throw Object.assign(new Error('Insufficient points'), { statusCode: 422 })
  // 1 point = Rp 100 discount
  const discountAmount = points * 100
  await app.prisma.customer.update({
    where: { id: customerId },
    data: { loyaltyPoints: { decrement: points } },
  })
  return { pointsRedeemed: points, discountAmount }
}
