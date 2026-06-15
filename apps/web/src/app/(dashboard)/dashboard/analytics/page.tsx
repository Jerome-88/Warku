'use client'

import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend,
} from 'recharts'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

function dateRange(days: number) {
  const to = new Date().toISOString().slice(0, 10)
  const from = new Date(Date.now() - (days - 1) * 86400000).toISOString().slice(0, 10)
  return { from, to }
}

interface TrendRow { day: string; revenue: number; cogs: number; gross_profit: number }
interface TopProduct { product_name: string; total_qty: number; total_revenue: number; total_profit: number }
interface SlowMover { product_id: string; product_name: string; category: string | null; total_qty: number; current_stock: number }
interface Summary {
  total_revenue: string; total_cogs: string; gross_profit: string
  total_expenses: string; net_profit: string; transaction_count: number
}

const RUPIAH_TICK = (v: number) =>
  v >= 1_000_000 ? `${(v / 1_000_000).toFixed(1)}jt` : v >= 1_000 ? `${(v / 1_000).toFixed(0)}rb` : String(v)

export default function AnalyticsPage() {
  const [period, setPeriod] = useState(30)
  const { from, to } = dateRange(period)
  const params = `from=${from}&to=${to}`

  const { data: summary } = useQuery<Summary>({
    queryKey: ['analytics-summary', from, to],
    queryFn: async () => (await api.get(`/analytics/summary?${params}`)).data,
    staleTime: 60_000,
  })

  const { data: trends = [] } = useQuery<TrendRow[]>({
    queryKey: ['analytics-trends', from, to],
    queryFn: async () => (await api.get(`/analytics/trends?${params}`)).data,
    staleTime: 60_000,
  })

  const { data: topProducts = [] } = useQuery<TopProduct[]>({
    queryKey: ['analytics-top-products', from, to],
    queryFn: async () => (await api.get(`/analytics/top-products?${params}&limit=10`)).data,
    staleTime: 60_000,
  })

  const { data: slowMovers = [] } = useQuery<SlowMover[]>({
    queryKey: ['analytics-slow-movers', from, to],
    queryFn: async () => (await api.get(`/analytics/slow-movers?${params}&limit=10`)).data,
    staleTime: 60_000,
  })

  const periods = [
    { label: '7 hari', value: 7 },
    { label: '30 hari', value: 30 },
    { label: '90 hari', value: 90 },
  ]

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Analitik</h1>
          <p className="text-sm text-zinc-500">Tren penjualan dan profitabilitas</p>
        </div>
        <div className="flex gap-2">
          {periods.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={`px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                period === p.value
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
        {[
          { label: 'Penjualan', value: summary?.total_revenue, color: 'text-blue-600' },
          { label: 'Laba Kotor', value: summary?.gross_profit, color: 'text-green-600' },
          { label: 'Laba Bersih', value: summary?.net_profit, color: 'text-purple-600' },
          { label: 'HPP', value: summary?.total_cogs, color: 'text-orange-600' },
          { label: 'Pengeluaran', value: summary?.total_expenses, color: 'text-red-600' },
          { label: 'Transaksi', value: summary?.transaction_count?.toString(), color: 'text-zinc-600' },
        ].map((s) => (
          <div key={s.label} className="bg-white rounded-xl border border-zinc-200 p-4">
            <p className="text-xs text-zinc-500 mb-1">{s.label}</p>
            <p className={`text-lg font-bold ${s.color}`}>
              {s.value != null
                ? s.label === 'Transaksi' ? s.value : formatRupiah(Number(s.value))
                : '—'}
            </p>
          </div>
        ))}
      </div>

      {/* Revenue & profit trend */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 mb-5">
        <h2 className="text-sm font-semibold text-zinc-700 mb-4">Tren Penjualan & Laba</h2>
        {trends.length === 0 ? (
          <p className="text-sm text-zinc-400 text-center py-8">Belum ada data</p>
        ) : (
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={trends}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis dataKey="day" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
              <YAxis tickFormatter={RUPIAH_TICK} tick={{ fontSize: 11 }} />
              <Tooltip formatter={(v: number) => formatRupiah(v)} labelFormatter={(l) => `Tanggal: ${l}`} />
              <Legend />
              <Line type="monotone" dataKey="revenue" name="Penjualan" stroke="#3b82f6" dot={false} strokeWidth={2} />
              <Line type="monotone" dataKey="gross_profit" name="Laba Kotor" stroke="#22c55e" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Top products */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-5 mb-5">
        <h2 className="text-sm font-semibold text-zinc-700 mb-4">Produk Terlaris</h2>
        {topProducts.length === 0 ? (
          <p className="text-sm text-zinc-400 text-center py-8">Belum ada data</p>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={topProducts} layout="vertical" margin={{ left: 100 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
              <XAxis type="number" tickFormatter={RUPIAH_TICK} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="product_name" tick={{ fontSize: 11 }} width={100} />
              <Tooltip formatter={(v: number) => formatRupiah(v)} />
              <Legend />
              <Bar dataKey="total_revenue" name="Revenue" fill="#3b82f6" radius={[0, 4, 4, 0]} />
              <Bar dataKey="total_profit" name="Profit" fill="#22c55e" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Slow movers */}
      <div className="bg-white rounded-2xl border border-zinc-200 p-5">
        <h2 className="text-sm font-semibold text-zinc-700 mb-1">Produk Lambat (Slow Movers)</h2>
        <p className="text-xs text-zinc-400 mb-4">Produk berstock yang paling sedikit terjual dalam periode ini</p>
        {slowMovers.length === 0 ? (
          <p className="text-sm text-zinc-400 text-center py-8">Belum ada data</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-100">
                  <th className="text-left py-2 pr-4 text-xs text-zinc-400 font-medium">Produk</th>
                  <th className="text-left py-2 pr-4 text-xs text-zinc-400 font-medium">Kategori</th>
                  <th className="text-right py-2 pr-4 text-xs text-zinc-400 font-medium">Terjual</th>
                  <th className="text-right py-2 text-xs text-zinc-400 font-medium">Stok</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-50">
                {slowMovers.map((s) => (
                  <tr key={s.product_id} className="hover:bg-zinc-50">
                    <td className="py-2.5 pr-4 font-medium text-zinc-800">{s.product_name}</td>
                    <td className="py-2.5 pr-4 text-zinc-500 text-xs">{s.category ?? '—'}</td>
                    <td className="py-2.5 pr-4 text-right">
                      <span className={`font-semibold ${s.total_qty === 0 ? 'text-red-500' : 'text-orange-500'}`}>
                        {s.total_qty === 0 ? 'Tidak terjual' : `${s.total_qty} unit`}
                      </span>
                    </td>
                    <td className="py-2.5 text-right text-zinc-600">{s.current_stock} unit</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
