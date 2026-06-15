'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Clock, Bell, CheckCircle, Package, Search } from 'lucide-react'
import { api } from '@/lib/api'

interface PreOrder {
  id: string
  productId: string
  customerPhone: string
  qty: number
  notified: boolean
  createdAt: string
  product: { name: string; unit: string }
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000 / 3600)
  if (diff < 1) return 'Baru saja'
  if (diff < 24) return `${diff} jam lalu`
  return `${Math.floor(diff / 24)} hari lalu`
}

export default function PreOrdersPage() {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [notifying, setNotifying] = useState<string | null>(null)

  const { data: orders = [], isLoading } = useQuery<PreOrder[]>({
    queryKey: ['pre-orders'],
    queryFn: () => api.get('/pre-orders').then((r) => r.data),
    staleTime: 30_000,
  })

  const notifyMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/pre-orders/${id}/notify`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['pre-orders'] })
      setNotifying(null)
    },
  })

  const filtered = orders.filter((o) =>
    o.product.name.toLowerCase().includes(search.toLowerCase()) ||
    o.customerPhone.includes(search)
  )

  // Group by product
  const byProduct = filtered.reduce<Record<string, PreOrder[]>>((acc, o) => {
    const key = o.product.name
    if (!acc[key]) acc[key] = []
    acc[key].push(o)
    return acc
  }, {})

  return (
    <div>
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-[18px] font-extrabold text-slate-900">Daftar Pre-Order</h1>
          <p className="text-[12px] text-slate-400 mt-0.5">
            Pelanggan yang menunggu restok produk · {orders.length} antrian aktif
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari produk atau nomor pelanggan..."
          className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white rounded-2xl border border-slate-200 p-5 animate-pulse">
              <div className="h-4 bg-slate-100 rounded w-1/3 mb-3" />
              <div className="space-y-2">
                <div className="h-3 bg-slate-100 rounded w-full" />
                <div className="h-3 bg-slate-100 rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-16">
          <Clock className="w-10 h-10 text-slate-200 mx-auto mb-3" />
          <p className="text-[13px] font-medium text-slate-400">Tidak ada antrian pre-order</p>
          <p className="text-[11px] text-slate-300 mt-1">
            Pelanggan dapat daftar antrian via WhatsApp bot
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(byProduct).map(([productName, entries]) => (
            <div key={productName} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              {/* Product header */}
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-3">
                <div className="w-8 h-8 bg-slate-100 rounded-xl flex items-center justify-center shrink-0">
                  <Package className="w-4 h-4 text-slate-500" />
                </div>
                <div>
                  <p className="text-[13px] font-bold text-slate-900">{productName}</p>
                  <p className="text-[10px] text-slate-400">
                    {entries.length} pelanggan menunggu ·{' '}
                    Total: {entries.reduce((s, e) => s + e.qty, 0)} {entries[0]?.product.unit ?? ''}
                  </p>
                </div>
                <span className="ml-auto text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-1 rounded-full">
                  {entries.length} antrian
                </span>
              </div>

              {/* Entry list */}
              <div className="divide-y divide-slate-50">
                {entries.map((entry) => (
                  <div key={entry.id} className="px-5 py-3 flex items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-[13px] font-semibold text-slate-800">
                          {entry.customerPhone}
                        </p>
                        <span className="text-[10px] bg-blue-50 text-blue-600 border border-blue-100 px-1.5 py-0.5 rounded-full font-medium">
                          {entry.qty} {entry.product.unit}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 mt-0.5">
                        <Clock className="w-2.5 h-2.5 text-slate-300" />
                        <p className="text-[10px] text-slate-400">{timeAgo(entry.createdAt)}</p>
                      </div>
                    </div>

                    {notifying === entry.id ? (
                      <div className="flex gap-2 shrink-0">
                        <button
                          onClick={() => notifyMutation.mutate(entry.id)}
                          disabled={notifyMutation.isPending}
                          className="text-[11px] font-bold px-3 py-1.5 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                        >
                          {notifyMutation.isPending ? 'Memproses...' : 'Ya, Tandai Notified'}
                        </button>
                        <button
                          onClick={() => setNotifying(null)}
                          className="text-[11px] text-slate-500 px-2 py-1.5 hover:text-slate-700"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setNotifying(entry.id)}
                        className="shrink-0 flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 border border-slate-200 text-slate-600 rounded-xl hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50 transition-colors"
                      >
                        <Bell className="w-3 h-3" />
                        Notifikasi
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Notify all action */}
              {entries.length > 1 && (
                <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <p className="text-[11px] text-slate-400">
                    Tandai semua sebagai sudah dihubungi
                  </p>
                  <button
                    onClick={() => {
                      for (const e of entries) {
                        notifyMutation.mutate(e.id)
                      }
                    }}
                    disabled={notifyMutation.isPending}
                    className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 disabled:opacity-50"
                  >
                    <CheckCircle className="w-3.5 h-3.5" />
                    Notifikasi Semua
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
