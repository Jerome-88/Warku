'use client'

import { MessageCircle } from 'lucide-react'
import Link from 'next/link'

interface Transaction {
  id: string
  total: string
  createdAt: string
  kasir: { name: string }
  items: Array<{
    product: { name: string }
    qty: string
    unitPrice: string
    subtotal: string
  }>
}

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency', currency: 'IDR', maximumFractionDigits: 0,
  }).format(n)
}

function buildWAText(tx: Transaction): string {
  const storeName = 'Warku Sembako'
  const date = new Date(tx.createdAt).toLocaleString('id-ID')
  const lines = tx.items
    .map((i) => `• ${i.product.name} x${i.qty} = ${formatRupiah(Number(i.subtotal))}`)
    .join('\n')
  const ref = tx.id.slice(0, 8).toUpperCase()
  return (
    `*${storeName}* — Struk Pembelian\n` +
    `Tanggal: ${date}\n` +
    `No: #${ref}\n\n` +
    `${lines}\n\n` +
    `*TOTAL: ${formatRupiah(Number(tx.total))}*\n\n` +
    `Terima kasih atas kunjungan Anda!`
  )
}

export function ReceiptActions({ tx }: { tx: Transaction }) {
  const waUrl = `https://wa.me/?text=${encodeURIComponent(buildWAText(tx))}`

  return (
    <div className="mt-4 print:hidden space-y-2">
      <button
        onClick={() => window.print()}
        className="w-full py-2 bg-zinc-900 text-white rounded-lg text-sm font-medium"
      >
        Cetak Struk
      </button>
      <a
        href={waUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex items-center justify-center gap-2 w-full py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors"
      >
        <MessageCircle className="w-4 h-4" />
        Kirim ke WhatsApp
      </a>
      <Link
        href="/pos"
        className="flex items-center justify-center w-full py-2 border border-zinc-200 text-zinc-600 rounded-lg text-sm font-medium hover:bg-zinc-50"
      >
        Kembali ke Kasir
      </Link>
    </div>
  )
}
