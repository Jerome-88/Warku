'use client'

import { useEffect, useState, useCallback, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { Search, LayoutGrid, RotateCcw, Bell } from 'lucide-react'
import Link from 'next/link'
import { useShiftStore } from '@/stores/shift.store'
import { useAuthStore } from '@/stores/auth.store'
import { useCartStore } from '@/stores/cart.store'
import { attachBarcodeListener } from '@/lib/barcode-listener'
import { api } from '@/lib/api'
import { ProductCard, type POSProduct } from '@/components/pos/ProductCard'
import { CartPanel } from '@/components/pos/CartPanel'

// ── Clock ──────────────────────────────────────────────────────────
function Clock() {
  const [time, setTime] = useState('')
  useEffect(() => {
    function tick() {
      setTime(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }))
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [])
  return <span className="text-slate-300 tabular-nums text-xs font-mono">{time}</span>
}

// ── Nav icon button ─────────────────────────────────────────────────
function NavBtn({
  href,
  icon: Icon,
  label,
  active,
}: {
  href?: string
  icon: React.ElementType
  label: string
  active?: boolean
}) {
  const cls = [
    'flex flex-col items-center gap-0.5 w-full py-2 rounded-lg transition-colors',
    active ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300',
  ].join(' ')

  if (href) {
    return (
      <Link href={href} className={cls} title={label}>
        <Icon className="w-5 h-5" />
        <span className="text-[8px] font-semibold leading-none">{label}</span>
      </Link>
    )
  }
  return (
    <button className={cls} title={label}>
      <Icon className="w-5 h-5" />
      <span className="text-[8px] font-semibold leading-none">{label}</span>
    </button>
  )
}

// ── Main POS page ────────────────────────────────────────────────────
export default function POSPage() {
  const router = useRouter()
  const shift = useShiftStore((s) => s.shift)
  const { fetch: fetchShift, isOpen } = useShiftStore()
  const user = useAuthStore((s) => s.user)
  const { items: cartItems, addItem, pricingTier } = useCartStore()

  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  useEffect(() => {
    fetchShift().then(() => {
      if (!useShiftStore.getState().isOpen) router.replace('/pos/shift')
    })
  }, [fetchShift, router])

  // Products query
  const { data: productsData, isLoading } = useQuery({
    queryKey: ['pos-products', search, activeCategory],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '500' })
      if (search) params.set('q', search)
      if (activeCategory) params.set('category', activeCategory)  // schema field is 'category' not 'categoryId'
      const res = await api.get(`/products?${params}`)
      return res.data.items as POSProduct[]
    },
    staleTime: 10_000,
    placeholderData: (prev) => prev,
  })

  // Categories query
  const { data: categories = [] } = useQuery({
    queryKey: ['pos-categories'],
    queryFn: async () => {
      const res = await api.get('/products/categories')
      return res.data as Array<{ id: string; name: string }>
    },
    staleTime: 5 * 60_000,
  })

  const products = productsData ?? []

  // Cart lookup for fast in-cart check
  const cartMap = useMemo(() => {
    const m: Record<string, number> = {}
    for (const i of cartItems) m[i.productId] = i.qty
    return m
  }, [cartItems])

  const handleAdd = useCallback((product: POSProduct) => {
    if (product.currentStock <= 0) return
    const activePrices = product.prices.filter((p) => p.isActive)
    const pricesMap: Record<string, number> = {}
    for (const p of activePrices) pricesMap[p.tier] = Number(p.price)
    const unitPrice = pricesMap[pricingTier] ?? pricesMap['RETAIL'] ?? 0
    if (!unitPrice) return
    addItem({
      productId: product.id,
      name: product.name,
      unit: product.unit,
      qty: 1,
      unitPrice,
      prices: pricesMap,
    })
  }, [addItem, pricingTier])

  // Barcode listener
  useEffect(() => {
    const detach = attachBarcodeListener(async (code) => {
      try {
        const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`)
        handleAdd(res.data as POSProduct)
      } catch { /* barcode not found */ }
    })
    return detach
  }, [handleAdd])

  if (!isOpen || !shift) return null

  return (
    <div className="w-screen h-screen overflow-hidden flex flex-col bg-slate-950 font-sans">

      {/* ── Topbar h-12 ─────────────────────────────────────────── */}
      <header className="h-12 shrink-0 bg-slate-900 border-b border-slate-800 flex items-center px-3 gap-3">
        {/* Brand */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-white font-bold text-sm tracking-tight hidden sm:block">
            {process.env.NEXT_PUBLIC_STORE_NAME ?? 'Warku'}
          </span>
        </div>

        {/* Search bar — center */}
        <div className="flex-1 max-w-md mx-auto relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk atau scan barcode..."
            className="w-full bg-slate-800 border border-slate-700 text-slate-100 placeholder:text-slate-500 text-xs rounded-lg pl-8 pr-3 py-2 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/30"
          />
        </div>

        {/* Right info */}
        <div className="flex items-center gap-3 shrink-0 ml-auto">
          <Clock />
          <div className="text-right hidden sm:block">
            <p className="text-[10px] text-slate-400 leading-none">Kasir</p>
            <p className="text-xs font-semibold text-slate-200 leading-none mt-0.5">
              {user?.name ?? '—'}
            </p>
          </div>
          <Link
            href="/pos/shift"
            className="text-[10px] font-semibold px-2 py-1 rounded-md bg-emerald-900/60 text-emerald-400 hover:bg-emerald-800/60 border border-emerald-800/60 transition-colors"
          >
            Shift
          </Link>
          <Link
            href="/dashboard"
            className="text-[10px] font-semibold px-2 py-1 rounded-md bg-slate-800 text-slate-400 hover:bg-slate-700 hover:text-slate-200 border border-slate-700 transition-colors"
          >
            Dashboard
          </Link>
        </div>
      </header>

      {/* ── Body ─────────────────────────────────────────────────── */}
      <div className="flex flex-1 overflow-hidden">

        {/* ── Left sidebar nav 56px ────────────────────────────── */}
        <nav className="w-14 shrink-0 bg-slate-900 border-r border-slate-800 flex flex-col items-center py-2 gap-1">
          <NavBtn icon={LayoutGrid} label="POS" active />
          <NavBtn href="/pos/shift" icon={RotateCcw} label="Shift" />
          <NavBtn href="/dashboard/inventory" icon={Bell} label="Stok" />
        </nav>

        {/* ── Product area ─────────────────────────────────────── */}
        <div className="flex-1 flex flex-col bg-slate-100 overflow-hidden">

          {/* Category pills */}
          <div className="h-10 shrink-0 bg-white border-b border-slate-200 flex items-center gap-1.5 px-3 overflow-x-auto scrollbar-none">
            <CategoryPill
              label="Semua"
              active={activeCategory === null}
              onClick={() => setActiveCategory(null)}
            />
            {categories.map((c) => (
              <CategoryPill
                key={c.id}
                label={c.name}
                active={activeCategory === c.id}
                onClick={() => setActiveCategory(c.id)}
              />
            ))}
          </div>

          {/* Product grid */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-3">
            {isLoading ? (
              <div className="grid grid-cols-4 gap-2.5">
                {Array.from({ length: 16 }).map((_, i) => (
                  <div key={i} className="h-32 rounded-xl bg-slate-200 animate-pulse" />
                ))}
              </div>
            ) : products.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-slate-400 gap-2">
                <Search className="w-10 h-10 text-slate-300" />
                <p className="text-sm font-medium">Produk tidak ditemukan</p>
                {search && (
                  <button
                    onClick={() => setSearch('')}
                    className="text-xs text-emerald-600 hover:underline"
                  >
                    Hapus pencarian
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-4 gap-2.5">
                {products.map((p) => {
                  const minStock = Number(p.minStock ?? 0)
                  return (
                    <ProductCard
                      key={p.id}
                      product={{ ...p, minStock }}
                      pricingTier={pricingTier}
                      inCart={!!cartMap[p.id]}
                      cartQty={cartMap[p.id]}
                      onAdd={() => handleAdd(p)}
                    />
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── Cart panel fixed 288px ────────────────────────────── */}
        <div className="w-72 shrink-0 border-l border-slate-200 flex flex-col overflow-hidden">
          <CartPanel shiftId={shift.id} />
        </div>
      </div>
    </div>
  )
}

// ── Category pill ────────────────────────────────────────────────────
function CategoryPill({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={[
        'pos-button shrink-0 px-3 py-1 text-[11px] font-semibold rounded-full border transition-colors whitespace-nowrap',
        active
          ? 'bg-slate-900 text-white border-slate-900'
          : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700',
      ].join(' ')}
    >
      {label}
    </button>
  )
}
