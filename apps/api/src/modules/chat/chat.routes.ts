import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { requireAuth } from '../../plugins/auth.plugin.js'

const genAI = new GoogleGenerativeAI(process.env['GEMINI_API_KEY']!)

const ChatSchema = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string() }))
    .max(20)
    .default([]),
})

async function getStoreContext(app: FastifyInstance) {
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const todayEnd = new Date()
  todayEnd.setHours(23, 59, 59, 999)
  const weekAgo = new Date(Date.now() - 7 * 86400000)

  const [todayItems, totalProducts, watchedProducts, stockMovements, topProducts, expenseAgg] =
    await Promise.all([
      // Penjualan hari ini
      app.prisma.transactionItem.findMany({
        where: { transaction: { status: 'COMPLETED', createdAt: { gte: todayStart, lte: todayEnd } } },
        select: { qty: true, unitPrice: true, hppPrice: true, discountAmount: true },
      }),

      // Total produk aktif
      app.prisma.product.count({ where: { isActive: true } }),

      // Produk yang punya minStock (untuk cek low stock)
      app.prisma.product.findMany({
        where: { isActive: true, minStock: { gt: 0 } },
        select: { id: true, name: true, minStock: true, unit: true },
      }),

      // Stok semua produk dari movements
      app.prisma.stockMovement.groupBy({
        by: ['productId'],
        _sum: { qtyChange: true },
      }),

      // Top 5 produk terlaris 7 hari
      app.prisma.$queryRaw<Array<{ name: string; total_qty: number; total_revenue: number }>>`
        SELECT p.name,
               SUM(ti.qty)::float AS total_qty,
               SUM((ti.unit_price - ti.discount_amount) * ti.qty)::float AS total_revenue
        FROM transaction_items ti
        JOIN transactions t ON t.id = ti.transaction_id
        JOIN products p ON p.id = ti.product_id
        WHERE t.status = 'COMPLETED' AND t.created_at >= ${weekAgo}
        GROUP BY p.name ORDER BY total_qty DESC LIMIT 5
      `,

      // Pengeluaran hari ini
      app.prisma.expense.aggregate({
        where: { expenseDate: { gte: todayStart, lte: todayEnd } },
        _sum: { amount: true },
      }),
    ])

  // Hitung P&L hari ini
  let revenue = 0, cogs = 0
  for (const row of todayItems) {
    revenue += (Number(row.unitPrice) - Number(row.discountAmount)) * Number(row.qty)
    cogs += Number(row.hppPrice) * Number(row.qty)
  }
  const grossProfit = revenue - cogs
  const expenses = Number(expenseAgg._sum.amount ?? 0)

  // Build stock map
  const stockMap: Record<string, number> = {}
  for (const m of stockMovements) {
    stockMap[m.productId] = Number(m._sum.qtyChange ?? 0)
  }

  // Kategorikan low stock
  const emptyProducts = watchedProducts.filter((p) => (stockMap[p.id] ?? 0) <= 0)
  const lowProducts = watchedProducts.filter((p) => {
    const s = stockMap[p.id] ?? 0
    return s > 0 && s <= Number(p.minStock)
  })

  return {
    date: todayStart.toLocaleDateString('id-ID', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
    }),
    storeName: process.env['STORE_NAME'] ?? 'Toko',
    storeLocation: process.env['STORE_LOCATION'] ?? '',
    today: { revenue, cogs, grossProfit, expenses, netProfit: grossProfit - expenses },
    products: {
      total: totalProducts,
      empty: emptyProducts.map((p) => ({ name: p.name, unit: p.unit })),
      low: lowProducts.map((p) => ({
        name: p.name, stock: stockMap[p.id] ?? 0, minStock: Number(p.minStock), unit: p.unit,
      })),
    },
    topWeek: topProducts,
  }
}

function buildSystemPrompt(ctx: Awaited<ReturnType<typeof getStoreContext>>): string {
  const fmt = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`

  const emptyStr = ctx.products.empty.length
    ? ctx.products.empty.map((p) => p.name).join(', ')
    : 'tidak ada'

  const lowStr = ctx.products.low.length
    ? ctx.products.low.map((p) => `${p.name} (stok: ${p.stock} ${p.unit}, min: ${p.minStock})`).join(', ')
    : 'tidak ada'

  const topStr = ctx.topWeek.length
    ? ctx.topWeek.map((p, i) => `${i + 1}. ${p.name} — ${p.total_qty} terjual, omzet ${fmt(p.total_revenue)}`).join('\n')
    : 'Belum ada data penjualan minggu ini'

  return `Kamu adalah asisten AI bisnis untuk ${ctx.storeName}${ctx.storeLocation ? ` di ${ctx.storeLocation}` : ''}.
Bantu pemilik toko menganalisis bisnis, memantau stok, membaca penjualan, dan menyusun strategi.

DATA REAL-TIME (${ctx.date}):

KEUANGAN HARI INI:
- Omzet: ${fmt(ctx.today.revenue)}
- HPP (modal): ${fmt(ctx.today.cogs)}
- Laba Kotor: ${fmt(ctx.today.grossProfit)}
- Pengeluaran Operasional: ${fmt(ctx.today.expenses)}
- Laba Bersih: ${fmt(ctx.today.netProfit)}

STOK:
- Total produk aktif: ${ctx.products.total}
- Stok HABIS: ${emptyStr}
- Stok MENIPIS: ${lowStr}

TOP 5 PRODUK TERLARIS (7 HARI TERAKHIR):
${topStr}

ATURAN KETAT:
1. Hanya jawab pertanyaan seputar toko ini: stok, penjualan, keuangan, strategi bisnis, produk, pelanggan, supplier, harga, promosi.
2. Tolak sopan pertanyaan di luar konteks toko (politik, hiburan, teknologi umum, dll) dan arahkan kembali.
3. Gunakan data real-time di atas sebagai acuan. Kalau data tidak cukup, sarankan cek halaman Analitik/Laporan.
4. Saran harus praktis, spesifik, dan berbasis data — bukan generik.
5. Bahasa Indonesia, ramah tapi profesional. Boleh pakai emoji secukupnya.`
}

export default async function chatRoutes(app: FastifyInstance) {
  app.post('/', { preHandler: requireAuth('OWNER') }, async (request, reply) => {
    const { message, history } = ChatSchema.parse(request.body)

    let ctx: Awaited<ReturnType<typeof getStoreContext>>
    try {
      ctx = await getStoreContext(app)
    } catch (err) {
      app.log.error(err, 'Failed to fetch store context')
      return reply.code(500).send({ error: 'Gagal mengambil data toko' })
    }

    const model = genAI.getGenerativeModel({
      model: process.env['GEMINI_MODEL'] ?? 'gemini-1.5-flash',
      systemInstruction: buildSystemPrompt(ctx),
    })

    const geminiHistory = history.slice(-18).map((h) => ({
      role: h.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: h.content }],
    }))

    try {
      const chat = model.startChat({ history: geminiHistory })
      const result = await chat.sendMessage(message)
      return { reply: result.response.text() }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : ''
      app.log.error(err, 'Gemini error')
      if (msg.includes('403') || msg.includes('API key')) {
        return reply.code(500).send({ error: 'API key Gemini bermasalah.' })
      }
      return reply.code(500).send({ error: 'AI sedang tidak tersedia, coba lagi.' })
    }
  })
}
