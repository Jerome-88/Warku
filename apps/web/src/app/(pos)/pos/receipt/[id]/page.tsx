import { notFound } from 'next/navigation'
import { ReceiptActions } from './ReceiptActions'

interface TransactionItem {
  id: string
  product: { name: string }
  qty: string
  unitPrice: string
  discountAmount: string
  subtotal: string
}

interface Transaction {
  id: string
  total: string
  subtotal: string
  discountAmount: string
  paymentMethod: string
  cashTendered: string | null
  changeAmount: string | null
  createdAt: string
  kasir: { name: string }
  items: TransactionItem[]
}

async function getTransaction(id: string): Promise<Transaction | null> {
  try {
    const apiUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001'
    const res = await fetch(`${apiUrl}/api/v1/transactions/${id}`, { cache: 'no-store' })
    if (!res.ok) return null
    return res.json()
  } catch {
    return null
  }
}

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n)
}

export default async function ReceiptPage({ params }: { params: { id: string } }) {
  const tx = await getTransaction(params.id)
  if (!tx) notFound()

  const storeName = process.env['STORE_NAME'] ?? 'Warku Sembako'

  return (
    <div className="min-h-screen bg-zinc-100 flex items-center justify-center p-4 print:bg-white print:p-0">
      <div className="bg-white rounded-xl shadow-sm w-full max-w-xs p-6 font-mono text-xs print:shadow-none print:rounded-none print:max-w-full">
        {/* Header */}
        <div className="text-center mb-4">
          <p className="font-bold text-sm">{storeName}</p>
          <p className="text-zinc-500">Struk Pembelian</p>
          <p className="text-zinc-400">{new Date(tx.createdAt).toLocaleString('id-ID')}</p>
        </div>

        <div className="border-t border-dashed border-zinc-300 my-3" />

        {/* Items */}
        <div className="space-y-1.5 mb-3">
          {tx.items.map((item) => {
            const qty = Number(item.qty)
            const price = Number(item.unitPrice)
            const discount = Number(item.discountAmount)
            const sub = Number(item.subtotal)
            return (
              <div key={item.id}>
                <div className="flex justify-between">
                  <span className="flex-1 truncate">{item.product.name}</span>
                  <span>{formatRupiah(sub)}</span>
                </div>
                <div className="text-zinc-400 text-[10px]">
                  {qty} × {formatRupiah(price)}
                  {discount > 0 && ` - diskon ${formatRupiah(discount * qty)}`}
                </div>
              </div>
            )
          })}
        </div>

        <div className="border-t border-dashed border-zinc-300 my-3" />

        {/* Totals */}
        <div className="space-y-1">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatRupiah(Number(tx.subtotal))}</span>
          </div>
          {Number(tx.discountAmount) > 0 && (
            <div className="flex justify-between text-green-700">
              <span>Diskon</span>
              <span>- {formatRupiah(Number(tx.discountAmount))}</span>
            </div>
          )}
          <div className="flex justify-between font-bold text-sm">
            <span>TOTAL</span>
            <span>{formatRupiah(Number(tx.total))}</span>
          </div>
          <div className="flex justify-between text-zinc-500">
            <span>Metode</span>
            <span>{tx.paymentMethod}</span>
          </div>
          {tx.cashTendered && (
            <>
              <div className="flex justify-between">
                <span>Tunai</span>
                <span>{formatRupiah(Number(tx.cashTendered))}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Kembali</span>
                <span>{formatRupiah(Number(tx.changeAmount ?? 0))}</span>
              </div>
            </>
          )}
        </div>

        <div className="border-t border-dashed border-zinc-300 my-3" />

        <div className="text-center text-zinc-400">
          <p>Kasir: {tx.kasir.name}</p>
          <p className="mt-2">Terima kasih atas kunjungan Anda!</p>
          <p className="text-[10px] mt-1">#{tx.id.slice(0, 8).toUpperCase()}</p>
        </div>

        {/* Actions — hidden on print */}
        <ReceiptActions tx={tx} />
      </div>
    </div>
  )
}
