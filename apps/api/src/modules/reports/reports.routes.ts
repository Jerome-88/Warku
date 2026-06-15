import type { FastifyInstance } from 'fastify'
import ExcelJS from 'exceljs'
import PDFDocument from 'pdfkit'
import { requireAuth } from '../../plugins/auth.plugin.js'

export default async function reportsRoutes(app: FastifyInstance) {
  // GET /reports/sales.xlsx?from=&to=
  app.get('/sales.xlsx', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { from, to } = req.query as { from: string; to: string }
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const rows = await app.prisma.transactionItem.findMany({
      where: { transaction: { status: 'COMPLETED', createdAt: { gte: fromDate, lte: toDate } } },
      include: {
        product: { select: { name: true } },
        transaction: { select: { createdAt: true, paymentMethod: true, kasir: { select: { name: true } } } },
      },
      orderBy: { transaction: { createdAt: 'asc' } },
    })

    const wb = new ExcelJS.Workbook()
    wb.creator = 'Warku POS'
    const ws = wb.addWorksheet('Penjualan')

    ws.columns = [
      { header: 'Tanggal', key: 'date', width: 20 },
      { header: 'Kasir', key: 'kasir', width: 16 },
      { header: 'Produk', key: 'product', width: 24 },
      { header: 'Qty', key: 'qty', width: 8 },
      { header: 'Harga Jual', key: 'unit_price', width: 16 },
      { header: 'HPP', key: 'hpp', width: 16 },
      { header: 'Diskon', key: 'discount', width: 14 },
      { header: 'Subtotal', key: 'subtotal', width: 16 },
      { header: 'Laba', key: 'profit', width: 16 },
      { header: 'Metode', key: 'method', width: 12 },
    ]

    ws.getRow(1).font = { bold: true }
    ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF18181B' } }
    ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }

    for (const r of rows) {
      const qty = Number(r.qty)
      const unitPrice = Number(r.unitPrice)
      const hpp = Number(r.hppPrice)
      const discount = Number(r.discountAmount)
      const subtotal = (unitPrice - discount) * qty
      const profit = (unitPrice - discount - hpp) * qty
      ws.addRow({
        date: r.transaction.createdAt.toLocaleString('id-ID'),
        kasir: r.transaction.kasir.name,
        product: r.product.name,
        qty,
        unit_price: unitPrice,
        hpp,
        discount,
        subtotal,
        profit,
        method: r.transaction.paymentMethod,
      })
    }

    // Totals
    const totalRow = ws.addRow({
      date: 'TOTAL', kasir: '', product: '',
      qty: { formula: `SUM(D2:D${rows.length + 1})` } as any,
      unit_price: '',
      hpp: '',
      discount: '',
      subtotal: { formula: `SUM(H2:H${rows.length + 1})` } as any,
      profit: { formula: `SUM(I2:I${rows.length + 1})` } as any,
      method: '',
    })
    totalRow.font = { bold: true }

    const buf = await wb.xlsx.writeBuffer()
    return reply
      .header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .header('Content-Disposition', `attachment; filename="penjualan-${from}-${to}.xlsx"`)
      .send(buf)
  })

  // GET /reports/sales.pdf?from=&to=
  app.get('/sales.pdf', { preHandler: requireAuth('OWNER') }, async (req, reply) => {
    const { from, to } = req.query as { from: string; to: string }
    const fromDate = new Date(from)
    const toDate = new Date(to + 'T23:59:59.999Z')

    const rows = await app.prisma.transactionItem.findMany({
      where: { transaction: { status: 'COMPLETED', createdAt: { gte: fromDate, lte: toDate } } },
      include: {
        product: { select: { name: true } },
        transaction: { select: { createdAt: true, paymentMethod: true } },
      },
      orderBy: { transaction: { createdAt: 'asc' } },
    })

    const doc = new PDFDocument({ margin: 40, size: 'A4' })
    const chunks: Buffer[] = []
    doc.on('data', (c) => chunks.push(c))

    const storeName = process.env['STORE_NAME'] ?? 'Warku POS'
    const fmt = (n: number) => `Rp${n.toLocaleString('id-ID')}`

    doc.fontSize(16).font('Helvetica-Bold').text(storeName, { align: 'center' })
    doc.fontSize(10).font('Helvetica').text(`Laporan Penjualan: ${from} s/d ${to}`, { align: 'center' })
    doc.moveDown()

    let totalRevenue = 0, totalProfit = 0
    for (const r of rows) {
      const qty = Number(r.qty)
      const unitPrice = Number(r.unitPrice)
      const hpp = Number(r.hppPrice)
      const discount = Number(r.discountAmount)
      const subtotal = (unitPrice - discount) * qty
      const profit = (unitPrice - discount - hpp) * qty
      totalRevenue += subtotal
      totalProfit += profit

      doc.fontSize(9).text(
        `${r.transaction.createdAt.toLocaleDateString('id-ID')}  ${r.product.name}  ${qty}x${fmt(unitPrice)}  → ${fmt(subtotal)}  (laba: ${fmt(profit)})`
      )
    }

    doc.moveDown().fontSize(11).font('Helvetica-Bold')
    doc.text(`Total Revenue: ${fmt(totalRevenue)}`)
    doc.text(`Total Laba Kotor: ${fmt(totalProfit)}`)

    doc.end()

    await new Promise<void>((res) => doc.on('end', res))
    const pdfBuf = Buffer.concat(chunks)

    return reply
      .header('Content-Type', 'application/pdf')
      .header('Content-Disposition', `attachment; filename="penjualan-${from}-${to}.pdf"`)
      .send(pdfBuf)
  })
}
