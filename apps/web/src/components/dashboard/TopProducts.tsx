'use client'

import { useQuery } from '@tanstack/react-query'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

interface TopProduct {
  product_id: string
  product_name: string
  total_qty: number
  total_revenue: number
  total_profit: number
}

const RANK_STYLE = ['bg-amber-400 text-white', 'bg-slate-300 text-white', 'bg-orange-300 text-white']

interface Props {
  from: string
  to: string
  limit?: number
}

export function TopProducts({ from, to, limit = 5 }: Props) {
  const { data: products = [], isLoading } = useQuery<TopProduct[]>({
    queryKey: ['top-products', from, to, limit],
    queryFn: async () =>
      (await api.get(`/analytics/top-products?from=${from}&to=${to}&limit=${limit}`)).data,
    staleTime: 60_000,
  })

  const maxRevenue = products[0]?.total_revenue ?? 1

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="text-[13px] font-bold text-slate-900">Produk Terlaris</h3>
        <p className="text-[11px] text-slate-400">Berdasarkan revenue periode ini</p>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 animate-pulse">
              <div className="w-5 h-5 rounded-full bg-slate-100 shrink-0" />
              <div className="flex-1 space-y-1">
                <div className="h-3 bg-slate-100 rounded w-3/4" />
                <div className="h-1.5 bg-slate-100 rounded w-full" />
              </div>
              <div className="h-3 w-16 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="flex-1 flex items-center justify-center text-slate-400 text-sm py-8">
          Belum ada data penjualan
        </div>
      ) : (
        <div className="space-y-3 flex-1">
          {products.map((p, i) => {
            const pct = maxRevenue > 0 ? (p.total_revenue / maxRevenue) * 100 : 0
            const rankStyle = RANK_STYLE[i] ?? 'bg-slate-100 text-slate-500'
            return (
              <div key={p.product_id} className="flex items-center gap-3">
                {/* Rank badge */}
                <span
                  className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black ${rankStyle}`}
                >
                  {i + 1}
                </span>

                {/* Name + bar */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[12px] font-semibold text-slate-800 truncate">
                      {p.product_name}
                    </span>
                    <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">
                      {p.total_qty} unit
                    </span>
                  </div>
                  {/* Progress bar */}
                  <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-500 rounded-full transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Revenue */}
                <span className="shrink-0 text-[12px] font-bold text-slate-900 tabular-nums">
                  {formatRupiah(p.total_revenue)}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
