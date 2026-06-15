'use client'

import { useQuery } from '@tanstack/react-query'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

interface TrendRow {
  day: string
  revenue: number
  cogs: number
  gross_profit: number
}

function dateRange(days: number) {
  const to = new Date()
  const from = new Date(Date.now() - (days - 1) * 86_400_000)
  return {
    from: from.toISOString().slice(0, 10),
    to: to.toISOString().slice(0, 10),
  }
}

const RUPIAH_TICK = (v: number) =>
  v >= 1_000_000
    ? `${(v / 1_000_000).toFixed(1)}jt`
    : v >= 1_000
    ? `${(v / 1_000).toFixed(0)}rb`
    : String(v)

const SHORT_DATE = (d: string) => {
  const [, m, day] = d.split('-')
  return `${Number(day)}/${Number(m)}`
}

interface Props {
  days?: number
}

export function RevenueTrendChart({ days = 7 }: Props) {
  const { from, to } = dateRange(days)

  const { data = [], isLoading } = useQuery<TrendRow[]>({
    queryKey: ['analytics-trends', from, to],
    queryFn: async () =>
      (await api.get(`/analytics/trends?from=${from}&to=${to}`)).data,
    staleTime: 60_000,
  })

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-[13px] font-bold text-slate-900">Tren Penjualan</h3>
          <p className="text-[11px] text-slate-400">{days} hari terakhir</p>
        </div>
        <div className="flex items-center gap-3 text-[11px]">
          <span className="flex items-center gap-1 text-blue-600 font-medium">
            <span className="w-3 h-0.5 bg-blue-500 rounded inline-block" />
            Penjualan
          </span>
          <span className="flex items-center gap-1 text-emerald-600 font-medium">
            <span className="w-3 h-0.5 bg-emerald-500 rounded inline-block" />
            Laba Kotor
          </span>
        </div>
      </div>

      {isLoading ? (
        <div className="h-48 bg-slate-50 rounded-xl animate-pulse" />
      ) : data.length === 0 ? (
        <div className="h-48 flex items-center justify-center text-slate-400 text-sm">
          Belum ada data penjualan
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={200}>
          <LineChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="day"
              tickFormatter={SHORT_DATE}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={RUPIAH_TICK}
              tick={{ fontSize: 10, fill: '#94a3b8' }}
              axisLine={false}
              tickLine={false}
              width={42}
            />
            <Tooltip
              formatter={(v: number, name: string) => [
                formatRupiah(v),
                name === 'revenue' ? 'Penjualan' : 'Laba Kotor',
              ]}
              labelFormatter={(l: string) => `Tanggal ${l}`}
              contentStyle={{
                fontSize: 12,
                borderRadius: 10,
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 6px -1px rgb(0 0 0 / .08)',
              }}
            />
            <Line
              type="monotone"
              dataKey="revenue"
              name="revenue"
              stroke="#3b82f6"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4 }}
            />
            <Line
              type="monotone"
              dataKey="gross_profit"
              name="gross_profit"
              stroke="#10b981"
              strokeWidth={2.5}
              dot={false}
              activeDot={{ r: 4 }}
            />
          </LineChart>
        </ResponsiveContainer>
      )}
    </div>
  )
}
