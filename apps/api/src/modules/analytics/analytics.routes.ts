import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { requireAuth } from '../../plugins/auth.plugin.js'

const DateRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})

export default async function analyticsRoutes(app: FastifyInstance) {
  // GET /analytics/summary?from=&to=
  app.get('/summary', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { from, to } = DateRangeSchema.parse(request.query)
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const rows = await app.prisma.transactionItem.findMany({
      where: { transaction: { status: 'COMPLETED', createdAt: { gte: fromDate, lte: toDate } } },
      select: { qty: true, unitPrice: true, hppPrice: true, discountAmount: true, transactionId: true },
    })

    let totalRevenue = 0
    let totalCogs = 0
    const txIds = new Set<string>()

    for (const row of rows) {
      const qty = Number(row.qty)
      totalRevenue += (Number(row.unitPrice) - Number(row.discountAmount)) * qty
      totalCogs += Number(row.hppPrice) * qty
      txIds.add(row.transactionId)
    }

    // Expenses in period
    const expenseAgg = await app.prisma.expense.aggregate({
      where: { expenseDate: { gte: fromDate, lte: toDate } },
      _sum: { amount: true },
    })
    const totalExpenses = Number(expenseAgg._sum.amount ?? 0)
    const grossProfit = totalRevenue - totalCogs
    const netProfit = grossProfit - totalExpenses

    return {
      total_revenue: totalRevenue.toFixed(2),
      total_cogs: totalCogs.toFixed(2),
      gross_profit: grossProfit.toFixed(2),
      total_expenses: totalExpenses.toFixed(2),
      net_profit: netProfit.toFixed(2),
      transaction_count: txIds.size,
    }
  })

  // GET /analytics/trends?from=&to= — daily breakdown
  app.get('/trends', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { from, to } = DateRangeSchema.parse(request.query)
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const rows = await app.prisma.$queryRaw<Array<{
      day: string; revenue: number; cogs: number
    }>>`
      SELECT
        DATE(t.created_at)::text AS day,
        SUM((ti.unit_price - ti.discount_amount) * ti.qty)::float AS revenue,
        SUM(ti.hpp_price * ti.qty)::float AS cogs
      FROM transaction_items ti
      JOIN transactions t ON t.id = ti.transaction_id
      WHERE t.status = 'COMPLETED'
        AND t.created_at >= ${fromDate}
        AND t.created_at <= ${toDate}
      GROUP BY DATE(t.created_at)
      ORDER BY day
    `

    return rows.map((r) => ({
      day: r.day,
      revenue: Number(r.revenue),
      cogs: Number(r.cogs),
      gross_profit: Number(r.revenue) - Number(r.cogs),
    }))
  })

  // GET /analytics/top-products?from=&to=&limit=10
  app.get('/top-products', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { from, to, limit } = request.query as { from: string; to: string; limit?: string }
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')
    const take = Math.min(Number(limit ?? 10), 50)

    const rows = await app.prisma.$queryRaw<Array<{
      product_id: string; product_name: string; total_qty: number; total_revenue: number; total_profit: number
    }>>`
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        SUM(ti.qty)::float AS total_qty,
        SUM((ti.unit_price - ti.discount_amount) * ti.qty)::float AS total_revenue,
        SUM((ti.unit_price - ti.discount_amount - ti.hpp_price) * ti.qty)::float AS total_profit
      FROM transaction_items ti
      JOIN transactions t ON t.id = ti.transaction_id
      JOIN products p ON p.id = ti.product_id
      WHERE t.status = 'COMPLETED'
        AND t.created_at >= ${fromDate}
        AND t.created_at <= ${toDate}
      GROUP BY p.id, p.name
      ORDER BY total_revenue DESC
      LIMIT ${take}
    `

    return rows
  })

  // GET /analytics/heatmap?from=&to= — sales by hour of day × day of week
  app.get('/heatmap', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { from, to } = DateRangeSchema.parse(request.query)
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const rows = await app.prisma.$queryRaw<Array<{
      dow: number; hour: number; count: number
    }>>`
      SELECT
        EXTRACT(DOW FROM t.created_at)::int AS dow,
        EXTRACT(HOUR FROM t.created_at)::int AS hour,
        COUNT(*)::int AS count
      FROM transactions t
      WHERE t.status = 'COMPLETED'
        AND t.created_at >= ${fromDate}
        AND t.created_at <= ${toDate}
      GROUP BY dow, hour
      ORDER BY dow, hour
    `

    return rows
  })

  // GET /analytics/slow-movers?from=&to=&limit=10 — products with lowest sales in period
  app.get('/slow-movers', { preHandler: requireAuth('OWNER') }, async (request) => {
    const { from, to, limit } = request.query as { from: string; to: string; limit?: string }
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')
    const take = Math.min(Number(limit ?? 10), 50)

    // Products that exist but had zero or low sales in period
    const rows = await app.prisma.$queryRaw<Array<{
      product_id: string
      product_name: string
      category: string | null
      total_qty: number
      current_stock: number
    }>>`
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.category,
        COALESCE(sales.total_qty, 0)::float AS total_qty,
        COALESCE(stock.current_stock, 0)::float AS current_stock
      FROM products p
      LEFT JOIN (
        SELECT ti.product_id, SUM(ti.qty)::float AS total_qty
        FROM transaction_items ti
        JOIN transactions t ON t.id = ti.transaction_id
        WHERE t.status = 'COMPLETED'
          AND t.created_at >= ${fromDate}
          AND t.created_at <= ${toDate}
        GROUP BY ti.product_id
      ) sales ON sales.product_id = p.id
      LEFT JOIN (
        SELECT sm.product_id, SUM(sm.qty_change)::float AS current_stock
        FROM stock_movements sm
        GROUP BY sm.product_id
      ) stock ON stock.product_id = p.id
      WHERE p.is_active = true
        AND COALESCE(stock.current_stock, 0) > 0
      ORDER BY total_qty ASC
      LIMIT ${take}
    `

    return rows
  })

  // GET /analytics/cashflow?from=&to=
  app.get('/cashflow', { preHandler: requireAuth('OWNER') }, async (req) => {
    const { from, to } = DateRangeSchema.parse(req.query)
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const flows = await app.prisma.cashFlow.findMany({
      where: { flowDate: { gte: fromDate, lte: toDate } },
      select: { type: true, category: true, amount: true, flowDate: true },
      orderBy: { flowDate: 'asc' },
    })

    let totalIn = 0
    let totalOut = 0
    const dayMap: Record<string, { in: number; out: number }> = {}
    const catMap: Record<string, { type: string; amount: number }> = {}

    for (const f of flows) {
      const amt = Number(f.amount)
      const day = f.flowDate.toISOString().slice(0, 10)
      if (!dayMap[day]) dayMap[day] = { in: 0, out: 0 }

      if (f.type === 'IN') { totalIn += amt; dayMap[day].in += amt }
      else                  { totalOut += amt; dayMap[day].out += amt }

      const catKey = f.category as string
      if (!catMap[catKey]) catMap[catKey] = { type: f.type as string, amount: 0 }
      catMap[catKey]!.amount += amt
    }

    const labels: Record<string, string> = {
      SALES_CASH: 'Penjualan Tunai', SALES_TRANSFER: 'Transfer',
      SALES_QRIS: 'QRIS', VOID_REVERSAL: 'Void',
      OPERATIONAL: 'Biaya Operasional', MANUAL: 'Manual',
    }

    return {
      totalIn,
      totalOut,
      net: totalIn - totalOut,
      dailyData: Object.entries(dayMap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, v]) => ({ date, in: v.in, out: v.out })),
      categories: Object.entries(catMap).map(([key, v]) => ({
        label: labels[key] ?? key,
        type: v.type,
        amount: v.amount,
      })),
    }
  })

  // GET /analytics/forecast?productId=&days=14 — 14-day moving average consumption
  app.get('/forecast', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { productId, days } = req.query as { productId: string; days?: string }
    if (!productId) return reply.code(400).send({ error: 'productId required' })

    const lookback = Number(days ?? 14)
    const since = new Date(Date.now() - lookback * 86400000)

    const rows = await app.prisma.$queryRaw<Array<{ day: string; sold: number }>>`
      SELECT
        DATE(sm.created_at)::text AS day,
        ABS(SUM(sm.qty_change))::float AS sold
      FROM stock_movements sm
      WHERE sm.product_id = ${productId}::uuid
        AND sm.type = 'SALE'
        AND sm.created_at >= ${since}
      GROUP BY DATE(sm.created_at)
      ORDER BY day
    `

    const totalSold = rows.reduce((s, r) => s + Number(r.sold), 0)
    const avgDailyConsumption = rows.length > 0 ? totalSold / lookback : 0

    // Current stock
    const stockAgg = await app.prisma.stockMovement.aggregate({
      where: { productId },
      _sum: { qtyChange: true },
    })
    const currentStock = Number(stockAgg._sum.qtyChange ?? 0)
    const daysRemaining = avgDailyConsumption > 0
      ? Math.floor(currentStock / avgDailyConsumption)
      : null

    return {
      productId,
      lookbackDays: lookback,
      avgDailyConsumption: Number(avgDailyConsumption.toFixed(3)),
      currentStock,
      daysRemaining,
      dailyData: rows,
    }
  })
}
