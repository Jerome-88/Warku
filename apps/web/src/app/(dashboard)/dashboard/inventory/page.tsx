'use client'

import { useState, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Search, AlertTriangle, Package, PackageX,
  Clock, ChevronRight, RefreshCw, TrendingDown, X,
} from 'lucide-react'
import Link from 'next/link'
import { api } from '@/lib/api'

// ── Types ─────────────────────────────────────────────────────────────────────

interface Product {
  id: string
  name: string
  unit: string
  currentStock: number
  stockStatus: 'OK' | 'LOW' | 'EMPTY'
  minStock: number
  category: { id: string; name: string } | null
  prices: Array<{ tier: string; price: string; isActive: boolean }>
}

interface LowStockAlert {
  productId: string
  productName: string
  unit: string
  currentStock: number
  minStock: number
  status: 'EMPTY' | 'LOW'
}

interface ExpiryAlert {
  batchId: string
  productId: string
  productName: string
  unit: string
  expiryDate: string | null
  daysLeft: number
  remainingQty: number
  isCritical: boolean
}

interface AlertsData {
  lowStock: LowStockAlert[]
  expiry: ExpiryAlert[]
}

// ── Constants ─────────────────────────────────────────────────────────────────

type Tab = 'ALL' | 'EMPTY' | 'LOW' | 'EXPIRY'

const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
  { id: 'ALL',    label: 'Semua',         icon: Package   },
  { id: 'EMPTY',  label: 'Kritis',        icon: PackageX  },
  { id: 'LOW',    label: 'Rendah',        icon: AlertTriangle },
  { id: 'EXPIRY', label: 'Hampir Expire', icon: Clock     },
]

// ── Stock progress bar ─────────────────────────────────────────────────────────

function StockBar({ stock, minStock, status }: {
  stock: number
  minStock: number
  status: 'OK' | 'LOW' | 'EMPTY'
}) {
  // percentage relative to 3× minStock (so minStock = 33%)
  const max = minStock > 0 ? minStock * 3 : Math.max(stock, 1)
  const pct = Math.min((stock / max) * 100, 100)

  const barColor =
    status === 'EMPTY' ? 'bg-red-500'
    : status === 'LOW'  ? 'bg-amber-500'
    : 'bg-emerald-500'

  const trackColor =
    status === 'EMPTY' ? 'bg-red-100'
    : status === 'LOW'  ? 'bg-amber-100'
    : 'bg-slate-100'

  return (
    <div className={`h-1.5 rounded-full ${trackColor} overflow-hidden`}>
      <div
        className={`h-full rounded-full transition-all duration-500 ${barColor}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

// ── Product card ──────────────────────────────────────────────────────────────

// ── Forecast Modal ───────────────────────────────────────────────────────────

interface ForecastData {
  productId: string
  lookbackDays: number
  avgDailyConsumption: number
  currentStock: number
  daysRemaining: number | null
}

function ForecastModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const { data, isLoading } = useQuery<ForecastData>({
    queryKey: ['forecast', product.id],
    queryFn: () =>
      api.get(`/analytics/forecast?productId=${product.id}&days=14`).then((r) => r.data),
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <TrendingDown className="w-4 h-4 text-blue-600" />
            <h3 className="text-[14px] font-bold text-slate-900">Perkiraan Stok</h3>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-[12px] font-semibold text-slate-500 mb-4">{product.name}</p>

        {isLoading ? (
          <div className="space-y-3 animate-pulse">
            {[1, 2, 3].map((i) => <div key={i} className="h-10 bg-slate-100 rounded-xl" />)}
          </div>
        ) : !data ? (
          <p className="text-[12px] text-slate-400 text-center py-4">Gagal memuat data</p>
        ) : (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-slate-50 rounded-xl p-3">
                <p className="text-[20px] font-extrabold text-slate-900 tabular-nums">{data.currentStock}</p>
                <p className="text-[10px] text-slate-400 mt-0.5">{product.unit} saat ini</p>
              </div>
              <div className="bg-blue-50 rounded-xl p-3">
                <p className="text-[20px] font-extrabold text-blue-700 tabular-nums">
                  {data.avgDailyConsumption.toFixed(1)}
                </p>
                <p className="text-[10px] text-blue-400 mt-0.5">{product.unit}/hari</p>
              </div>
              <div className={`rounded-xl p-3 ${
                data.daysRemaining === null ? 'bg-slate-50'
                : data.daysRemaining <= 7 ? 'bg-red-50' : data.daysRemaining <= 14 ? 'bg-amber-50' : 'bg-emerald-50'
              }`}>
                <p className={`text-[20px] font-extrabold tabular-nums ${
                  data.daysRemaining === null ? 'text-slate-400'
                  : data.daysRemaining <= 7 ? 'text-red-700' : data.daysRemaining <= 14 ? 'text-amber-700' : 'text-emerald-700'
                }`}>
                  {data.daysRemaining ?? '∞'}
                </p>
                <p className={`text-[10px] mt-0.5 ${
                  data.daysRemaining === null ? 'text-slate-400'
                  : data.daysRemaining <= 7 ? 'text-red-400' : data.daysRemaining <= 14 ? 'text-amber-500' : 'text-emerald-500'
                }`}>hari lagi</p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3 text-[11px] text-slate-500">
              <p>Berdasarkan penjualan <span className="font-semibold">{data.lookbackDays} hari</span> terakhir.</p>
              {data.daysRemaining !== null && data.daysRemaining <= 7 && (
                <p className="text-red-600 font-semibold mt-1">⚠ Segera restok!</p>
              )}
              {data.daysRemaining === null && (
                <p className="text-slate-400 mt-1">Tidak ada data penjualan — konsumsi tidak diketahui.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Product card ──────────────────────────────────────────────────────────────

function ProductCard({
  product,
  expiryDays,
  isCriticalExpiry,
}: {
  product: Product
  expiryDays?: number
  isCriticalExpiry?: boolean
}) {
  const [showForecast, setShowForecast] = useState(false)
  const borderColor =
    product.stockStatus === 'EMPTY' ? 'border-l-red-600 bg-red-50/30'
    : product.stockStatus === 'LOW'  ? 'border-l-amber-500 bg-amber-50/20'
    : 'border-l-transparent'

  const statusBadge = {
    OK:    { cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', label: 'Normal' },
    LOW:   { cls: 'bg-amber-50 text-amber-700 border-amber-200',       label: 'Rendah' },
    EMPTY: { cls: 'bg-red-50 text-red-700 border-red-200',             label: 'Habis'  },
  }[product.stockStatus]

  const minStock = Number(product.minStock)

  return (
    <>
    <div
      className={`border-l-4 border border-slate-200 rounded-xl px-4 py-3.5 ${borderColor} transition-colors hover:border-slate-300`}
    >
      {/* Row 1: name + badges */}
      <div className="flex items-start justify-between gap-3 mb-2">
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-slate-900 leading-tight truncate">
            {product.name}
          </p>
          {product.category && (
            <span className="text-[10px] text-slate-400 font-medium">{product.category.name}</span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Expiry badge */}
          {expiryDays !== undefined && (
            <span
              className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full border leading-none ${
                isCriticalExpiry
                  ? 'bg-red-50 text-red-700 border-red-200'
                  : 'bg-orange-50 text-orange-700 border-orange-200'
              }`}
            >
              <Clock className="w-2.5 h-2.5 inline mr-0.5" />
              {expiryDays <= 0 ? 'Kadaluarsa!' : `${expiryDays}h`}
            </span>
          )}

          {/* Status badge */}
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border leading-none ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>
      </div>

      {/* Row 2: stock bar */}
      <StockBar
        stock={product.currentStock}
        minStock={minStock}
        status={product.stockStatus}
      />

      {/* Row 3: stock numbers */}
      <div className="flex items-center justify-between mt-1.5">
        <div className="flex items-center gap-2">
          <span className={`text-[12px] font-bold tabular-nums ${
            product.stockStatus === 'EMPTY' ? 'text-red-600'
            : product.stockStatus === 'LOW'  ? 'text-amber-600'
            : 'text-slate-700'
          }`}>
            {product.currentStock} {product.unit}
          </span>
          {minStock > 0 && (
            <span className="text-[10px] text-slate-400">
              min {minStock} {product.unit}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowForecast(true)}
            className="text-[10px] text-blue-500 hover:text-blue-700 flex items-center gap-0.5 transition-colors font-medium"
          >
            <TrendingDown className="w-3 h-3" />
            Forecast
          </button>
          <Link
            href={`/dashboard/products?highlight=${product.id}`}
            className="text-[10px] text-slate-400 hover:text-slate-700 flex items-center gap-0.5 transition-colors"
          >
            Detail <ChevronRight className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </div>

    {showForecast && (
      <ForecastModal product={product} onClose={() => setShowForecast(false)} />
    )}
    </>
  )
}

// ── Expiry card (for Hampir Expire tab) ───────────────────────────────────────

function ExpiryCard({ alert }: { alert: ExpiryAlert }) {
  const isExpired = alert.daysLeft <= 0
  const isCrit = alert.isCritical

  return (
    <div
      className={`border-l-4 border border-slate-200 rounded-xl px-4 py-3.5 ${
        isExpired ? 'border-l-red-600 bg-red-50/30'
        : isCrit  ? 'border-l-red-500 bg-red-50/20'
        : 'border-l-orange-400 bg-orange-50/20'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-slate-900 leading-tight truncate">
            {alert.productName}
          </p>
          <p className="text-[10px] text-slate-400 mt-0.5">
            Sisa: {alert.remainingQty} {alert.unit}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <span
            className={`text-[11px] font-extrabold ${
              isExpired ? 'text-red-600'
              : isCrit  ? 'text-red-500'
              : 'text-orange-600'
            }`}
          >
            {isExpired
              ? 'KADALUARSA'
              : alert.daysLeft === 1
              ? 'Besok!'
              : `${alert.daysLeft} hari lagi`}
          </span>
          {alert.expiryDate && (
            <p className="text-[10px] text-slate-400 mt-0.5">
              {new Date(alert.expiryDate).toLocaleDateString('id-ID', {
                day: 'numeric', month: 'short', year: 'numeric',
              })}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Skeleton ──────────────────────────────────────────────────────────────────

function Skeleton() {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="border border-slate-200 rounded-xl p-4 animate-pulse">
          <div className="flex justify-between mb-3">
            <div className="space-y-1.5">
              <div className="h-3.5 bg-slate-100 rounded w-40" />
              <div className="h-2.5 bg-slate-100 rounded w-20" />
            </div>
            <div className="h-5 w-14 bg-slate-100 rounded-full" />
          </div>
          <div className="h-1.5 bg-slate-100 rounded-full" />
          <div className="h-2.5 bg-slate-100 rounded w-24 mt-2" />
        </div>
      ))}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function InventoryPage() {
  const [tab, setTab] = useState<Tab>('ALL')
  const [search, setSearch] = useState('')

  // Fetch all products (up to 500 for inventory view)
  const { data: productsRaw = [], isLoading: loadingProducts, refetch } = useQuery<Product[]>({
    queryKey: ['products-inventory', search],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '500' })
      if (search) params.set('q', search)
      const res = await api.get(`/products?${params}`)
      return res.data.items ?? []
    },
    staleTime: 30_000,
  })

  // Fetch alerts (low stock + expiry)
  const { data: alerts } = useQuery<AlertsData>({
    queryKey: ['inventory-alerts'],
    queryFn: () => api.get('/inventory/alerts').then((r) => r.data),
    staleTime: 60_000,
  })

  // Build expiry lookup: productId → soonest daysLeft
  const expiryMap = useMemo(() => {
    const m: Record<string, ExpiryAlert> = {}
    for (const e of (alerts?.expiry ?? [])) {
      const existing = m[e.productId]
      if (!existing || e.daysLeft < existing.daysLeft) m[e.productId] = e
    }
    return m
  }, [alerts])

  // Filter products by tab
  const products = useMemo(() => {
    switch (tab) {
      case 'EMPTY': return productsRaw.filter((p) => p.stockStatus === 'EMPTY')
      case 'LOW':   return productsRaw.filter((p) => p.stockStatus === 'LOW')
      default:      return productsRaw
    }
  }, [productsRaw, tab])

  // Expiry tab uses alerts data directly
  const expiryList = useMemo(() => {
    if (!alerts?.expiry) return []
    return [...alerts.expiry].sort((a, b) => a.daysLeft - b.daysLeft)
  }, [alerts])

  // Critical counts
  const emptyCount  = productsRaw.filter((p) => p.stockStatus === 'EMPTY').length
  const lowCount    = productsRaw.filter((p) => p.stockStatus === 'LOW').length
  const expiryCount = alerts?.expiry?.length ?? 0
  const critCount   = (alerts?.expiry ?? []).filter((e) => e.isCritical).length

  const hasCritical = emptyCount > 0 || critCount > 0

  const tabCounts: Record<Tab, number> = {
    ALL:    productsRaw.length,
    EMPTY:  emptyCount,
    LOW:    lowCount,
    EXPIRY: expiryCount,
  }

  const isLoading = loadingProducts

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-5">
        <div>
          <h1 className="text-[18px] font-extrabold text-slate-900">Inventaris Stok</h1>
          <p className="text-[12px] text-slate-400 mt-0.5">
            {productsRaw.length} produk aktif
          </p>
        </div>
        <button
          onClick={() => refetch()}
          className="flex items-center gap-1.5 text-[12px] text-slate-400 hover:text-slate-700 px-3 py-1.5 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* ── Critical alert bar ──────────────────────────────────── */}
      {hasCritical && (
        <div className="mb-4 flex items-start gap-3 bg-red-600 text-white rounded-xl px-4 py-3">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-[13px] font-bold leading-tight">
              Perhatian: Ada stok yang memerlukan tindakan segera
            </p>
            <p className="text-[11px] text-red-200 mt-0.5">
              {emptyCount > 0 && `${emptyCount} produk habis`}
              {emptyCount > 0 && critCount > 0 && ' · '}
              {critCount > 0 && `${critCount} batch kadaluarsa dalam 7 hari`}
            </p>
          </div>
          <button
            onClick={() => setTab('EMPTY')}
            className="shrink-0 text-[11px] font-bold text-red-100 hover:text-white underline-offset-2 hover:underline"
          >
            Lihat →
          </button>
        </div>
      )}

      {/* ── Search bar ──────────────────────────────────────────── */}
      {tab !== 'EXPIRY' && (
        <div className="relative mb-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk..."
            className="w-full pl-9 pr-3 py-2.5 text-[13px] border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
          />
        </div>
      )}

      {/* ── Filter tabs ─────────────────────────────────────────── */}
      <div className="flex gap-1 mb-4 overflow-x-auto pb-0.5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const count = tabCounts[id]
          const isActive = tab === id
          const hasAlert = (id === 'EMPTY' && emptyCount > 0) || (id === 'EXPIRY' && critCount > 0)
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={[
                'shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors',
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : hasAlert
                  ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700',
              ].join(' ')}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {count > 0 && (
                <span
                  className={`text-[10px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : hasAlert
                      ? 'bg-red-200 text-red-800'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ── Content ─────────────────────────────────────────────── */}
      {tab === 'EXPIRY' ? (
        /* ── Expiry list ── */
        <div>
          {expiryList.length === 0 ? (
            <div className="text-center py-16 text-slate-400">
              <Clock className="w-10 h-10 mx-auto mb-2 text-slate-200" />
              <p className="text-[13px] font-medium">Tidak ada batch yang hampir kadaluarsa</p>
              <p className="text-[11px] text-slate-300 mt-1">Semua batch masih dalam kondisi aman</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Section: kritis (≤7 hari) */}
              {expiryList.some((e) => e.isCritical) && (
                <>
                  <p className="text-[11px] font-bold text-red-600 uppercase tracking-wide px-0.5">
                    Kritis — ≤ 7 hari
                  </p>
                  {expiryList
                    .filter((e) => e.isCritical)
                    .map((e) => <ExpiryCard key={e.batchId} alert={e} />)}
                </>
              )}

              {/* Section: segera (8–30 hari) */}
              {expiryList.some((e) => !e.isCritical) && (
                <>
                  <p className="text-[11px] font-bold text-orange-600 uppercase tracking-wide px-0.5 mt-4">
                    Segera — 8–30 hari
                  </p>
                  {expiryList
                    .filter((e) => !e.isCritical)
                    .map((e) => <ExpiryCard key={e.batchId} alert={e} />)}
                </>
              )}
            </div>
          )}
        </div>
      ) : isLoading ? (
        <Skeleton />
      ) : products.length === 0 ? (
        <div className="text-center py-16 text-slate-400">
          <PackageX className="w-10 h-10 mx-auto mb-2 text-slate-200" />
          <p className="text-[13px] font-medium">
            {tab === 'EMPTY' ? 'Tidak ada stok yang habis' : tab === 'LOW' ? 'Tidak ada stok rendah' : 'Produk tidak ditemukan'}
          </p>
          {search && (
            <button
              onClick={() => setSearch('')}
              className="mt-2 text-[11px] text-slate-500 hover:text-slate-900 underline-offset-2 hover:underline"
            >
              Hapus pencarian
            </button>
          )}
        </div>
      ) : (
        /* ── Product list ── */
        <div className="space-y-2">
          {/* Section label for ALL tab when there are critical items */}
          {tab === 'ALL' && emptyCount > 0 && (
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wide px-0.5">
              {products.length} produk
            </p>
          )}
          {products.map((p) => {
            const expiry = expiryMap[p.id]
            return (
              <ProductCard
                key={p.id}
                product={p}
                expiryDays={expiry?.daysLeft}
                isCriticalExpiry={expiry?.isCritical}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}
