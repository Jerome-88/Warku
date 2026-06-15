'use client'

import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ShoppingCart,
  TrendingUp,
  DollarSign,
  BarChart2,
  AlertTriangle,
  RefreshCw,
  Bell,
} from 'lucide-react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { formatRupiah } from '@/lib/utils'
import { KpiCard } from '@/components/dashboard/KpiCard'
import { RevenueTrendChart } from '@/components/dashboard/RevenueTrendChart'
import { TopProducts } from '@/components/dashboard/TopProducts'
import { WaOrdersWidget } from '@/components/dashboard/WaOrdersWidget'

interface Summary {
  total_revenue: string
  total_cogs: string
  gross_profit: string
  total_expenses: string
  net_profit: string
  transaction_count: number
}

interface LowStockAlert {
  productId: string
  productName: string
  currentStock: number
  minStock: number
  status: 'EMPTY' | 'LOW'
}

interface ExpiryAlert {
  batchId: string
  productName: string
  daysLeft: number
  isCritical: boolean
}

function toDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function pct(now: number, prev: number): number {
  if (prev === 0) return now > 0 ? 100 : 0
  return ((now - prev) / prev) * 100
}

export default function DashboardPage() {
  const today = toDate(new Date())
  const yesterday = toDate(new Date(Date.now() - 86_400_000))
  const queryClient = useQueryClient()
  const [txBadge, setTxBadge] = useState(0)

  // Today summary
  const { data: todayData, isLoading, refetch } = useQuery<Summary>({
    queryKey: ['summary-today', today],
    queryFn: () => api.get(`/analytics/summary?from=${today}&to=${today}`).then((r) => r.data),
    staleTime: 60_000,
  })

  // Yesterday summary (for trend comparison)
  const { data: yestData } = useQuery<Summary>({
    queryKey: ['summary-yesterday', yesterday],
    queryFn: () =>
      api.get(`/analytics/summary?from=${yesterday}&to=${yesterday}`).then((r) => r.data),
    staleTime: 5 * 60_000,
  })

  // Alerts
  const { data: alertsData } = useQuery<{ lowStock: LowStockAlert[]; expiry: ExpiryAlert[] }>({
    queryKey: ['inventory-alerts'],
    queryFn: () => api.get('/inventory/alerts').then((r) => r.data),
    staleTime: 60_000,
  })

  const lowStock = alertsData?.lowStock ?? []
  const expiryAlerts = (alertsData?.expiry ?? []).filter((e) => e.isCritical)
  const totalAlerts = lowStock.length + expiryAlerts.length

  // Socket: new transaction → refresh summary + badge
  useEffect(() => {
    const socket = getSocket('OWNER')
    const onTx = () => {
      setTxBadge((n) => n + 1)
      queryClient.invalidateQueries({ queryKey: ['summary-today'] })
    }
    socket.on('shift:transaction', onTx)
    return () => { socket.off('shift:transaction', onTx) }
  }, [queryClient])

  // Derived KPI numbers
  const rev = Number(todayData?.total_revenue ?? 0)
  const profit = Number(todayData?.gross_profit ?? 0)
  const netProfit = Number(todayData?.net_profit ?? 0)
  const txCount = todayData?.transaction_count ?? 0

  const revY = Number(yestData?.total_revenue ?? 0)
  const profitY = Number(yestData?.gross_profit ?? 0)
  const netY = Number(yestData?.net_profit ?? 0)
  const txCountY = yestData?.transaction_count ?? 0
  const margin = rev > 0 ? ((profit / rev) * 100) : 0

  const dateLabel = new Date().toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  })

  return (
    <div className="space-y-5">
      {/* ── Page header ────────────────────────────────────────────── */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-[18px] font-extrabold text-slate-900 leading-tight">Laporan Harian</h1>
          <p className="text-[12px] text-slate-400 mt-0.5 capitalize">{dateLabel}</p>
          {txBadge > 0 && (
            <button
              onClick={() => { refetch(); setTxBadge(0) }}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full hover:bg-emerald-100"
            >
              <Bell className="w-3 h-3" />
              +{txBadge} transaksi baru — tap untuk refresh
            </button>
          )}
        </div>
        <button
          onClick={() => { refetch(); setTxBadge(0) }}
          className="flex items-center gap-1.5 text-[12px] text-slate-500 hover:text-slate-900 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* ── Alerts banner ──────────────────────────────────────────── */}
      {totalAlerts > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2.5">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <span className="text-[13px] font-bold text-red-700">
              {totalAlerts} Peringatan Memerlukan Perhatian
            </span>
            <Link
              href="/dashboard/inventory"
              className="ml-auto text-[11px] text-red-600 underline-offset-2 hover:underline font-medium"
            >
              Lihat inventaris →
            </Link>
          </div>
          <div className="space-y-1">
            {lowStock.slice(0, 3).map((a) => (
              <div key={a.productId} className="flex items-center gap-2">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${a.status === 'EMPTY' ? 'bg-red-500' : 'bg-orange-500'}`} />
                <span className="text-[12px] text-red-800 flex-1">
                  <span className="font-semibold">{a.productName}</span>
                  {' '}— stok {a.currentStock} (min {a.minStock})
                </span>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-full ${
                  a.status === 'EMPTY' ? 'bg-red-100 text-red-700' : 'bg-orange-100 text-orange-700'
                }`}>
                  {a.status === 'EMPTY' ? 'Habis' : 'Rendah'}
                </span>
              </div>
            ))}
            {expiryAlerts.slice(0, 2).map((a) => (
              <div key={a.batchId} className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full shrink-0 bg-red-600" />
                <span className="text-[12px] text-red-800 flex-1">
                  <span className="font-semibold">{a.productName}</span>
                  {' '}— kadaluarsa {a.daysLeft <= 0 ? 'hari ini!' : `${a.daysLeft} hari lagi`}
                </span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 text-red-700">
                  Kadaluarsa
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── 4 KPI cards ────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <KpiCard
          icon={ShoppingCart}
          label="Penjualan Hari Ini"
          value={formatRupiah(rev)}
          sub={`${txCount} transaksi`}
          trend={yestData ? { pct: pct(rev, revY), label: 'vs kemarin' } : undefined}
          accentBg="bg-blue-50"
          accentIcon="text-blue-600"
          loading={isLoading}
        />
        <KpiCard
          icon={TrendingUp}
          label="Laba Kotor"
          value={formatRupiah(profit)}
          sub="Setelah HPP"
          trend={yestData ? { pct: pct(profit, profitY), label: 'vs kemarin' } : undefined}
          accentBg="bg-emerald-50"
          accentIcon="text-emerald-600"
          loading={isLoading}
        />
        <KpiCard
          icon={DollarSign}
          label="Laba Bersih"
          value={formatRupiah(netProfit)}
          sub="Setelah pengeluaran"
          trend={yestData ? { pct: pct(netProfit, netY), label: 'vs kemarin' } : undefined}
          accentBg="bg-purple-50"
          accentIcon="text-purple-600"
          loading={isLoading}
        />
        <KpiCard
          icon={BarChart2}
          label="Gross Margin"
          value={`${margin.toFixed(1)}%`}
          sub={`${txCount} transaksi terlayani`}
          trend={yestData ? { pct: pct(txCount, txCountY), label: 'transaksi' } : undefined}
          accentBg="bg-orange-50"
          accentIcon="text-orange-600"
          loading={isLoading}
        />
      </div>

      {/* ── Revenue trend chart (full width) ───────────────────────── */}
      <RevenueTrendChart days={7} />

      {/* ── Bottom 2 columns: top products | WA orders ─────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TopProducts from={today} to={today} limit={5} />
        <WaOrdersWidget />
      </div>
    </div>
  )
}
