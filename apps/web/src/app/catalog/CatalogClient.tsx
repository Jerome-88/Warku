'use client'

import { useState, useMemo } from 'react'
import { Search, ShoppingBag } from 'lucide-react'

interface CatalogProduct {
  id: string
  name: string
  unit: string
  description: string | null
  category: { id: string; name: string } | null
  prices: Array<{ tier: string; price: string; isActive: boolean }>
  currentStock: number
}

function formatRupiah(n: number) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(n)
}

function ProductCard({ p }: { p: CatalogProduct }) {
  const retailPrice = p.prices.find((pr) => pr.tier === 'RETAIL' && pr.isActive)
  const grosirPrice = p.prices.find((pr) => pr.tier === 'GROSIR' && pr.isActive)
  const inStock = p.currentStock > 0

  return (
    <div
      className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all hover:shadow-md ${
        inStock ? 'border-zinc-200' : 'border-zinc-100 opacity-60'
      }`}
    >
      {/* Stock badge */}
      <div className="px-3 pt-3 pb-1 flex justify-between items-start">
        <span
          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
            inStock
              ? 'bg-emerald-50 text-emerald-700'
              : 'bg-red-50 text-red-700'
          }`}
        >
          {inStock ? `Stok: ${p.currentStock} ${p.unit}` : 'Stok habis'}
        </span>
        {p.category && (
          <span className="text-[10px] text-zinc-400">{p.category.name}</span>
        )}
      </div>

      {/* Name */}
      <div className="px-3 py-2">
        <p className="text-[13px] font-bold text-zinc-900 leading-tight">{p.name}</p>
        {p.description && (
          <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">{p.description}</p>
        )}
      </div>

      {/* Prices */}
      <div className="px-3 pb-3">
        {retailPrice ? (
          <p className="text-base font-extrabold text-zinc-900">
            {formatRupiah(Number(retailPrice.price))}
            <span className="text-[10px] text-zinc-400 font-normal ml-1">/{p.unit}</span>
          </p>
        ) : (
          <p className="text-[12px] text-zinc-400 italic">Hubungi toko</p>
        )}
        {grosirPrice && (
          <p className="text-[10px] text-zinc-400 mt-0.5">
            Grosir: {formatRupiah(Number(grosirPrice.price))}/{p.unit}
          </p>
        )}
      </div>
    </div>
  )
}

interface Props {
  products: CatalogProduct[]
  storeName: string
  waNumber?: string
}

export function CatalogClient({ products, storeName, waNumber }: Props) {
  const [search, setSearch] = useState('')
  const [activeCategory, setActiveCategory] = useState<string | null>(null)

  // Derive category list
  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of products) {
      if (p.category?.name) set.add(p.category.name)
    }
    return Array.from(set).sort()
  }, [products])

  // Filter
  const filtered = useMemo(() => {
    let list = products
    if (activeCategory) {
      list = list.filter((p) => p.category?.name === activeCategory)
    }
    if (search.trim()) {
      const q = search.toLowerCase()
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description?.toLowerCase().includes(q) ||
          p.category?.name.toLowerCase().includes(q)
      )
    }
    return list
  }, [products, activeCategory, search])

  const inStockCount = filtered.filter((p) => p.currentStock > 0).length

  return (
    <div className="min-h-screen bg-zinc-50 font-sans">
      {/* ── Header ─────────────────────────────────────────── */}
      <div className="bg-zinc-900 text-white pt-10 pb-8 px-4">
        <div className="max-w-2xl mx-auto text-center">
          <div className="w-12 h-12 bg-white/10 rounded-2xl flex items-center justify-center mx-auto mb-3">
            <ShoppingBag className="w-6 h-6" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight">{storeName}</h1>
          <p className="text-zinc-400 text-sm mt-1">Katalog Produk · {products.length} item</p>

          {/* Search */}
          <div className="relative mt-5 max-w-sm mx-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari produk..."
              className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl bg-white/10 border border-white/20 text-white placeholder:text-zinc-400 focus:outline-none focus:bg-white/15 focus:border-white/40"
            />
          </div>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-4 py-5">
        {/* ── Category tabs ───────────────────────────────── */}
        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
            <button
              onClick={() => setActiveCategory(null)}
              className={`shrink-0 px-3 py-1.5 text-[12px] font-semibold rounded-full border transition-colors ${
                activeCategory === null
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
              }`}
            >
              Semua ({products.length})
            </button>
            {categories.map((cat) => {
              const count = products.filter((p) => p.category?.name === cat).length
              return (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat === activeCategory ? null : cat)}
                  className={`shrink-0 px-3 py-1.5 text-[12px] font-semibold rounded-full border transition-colors ${
                    activeCategory === cat
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
                  }`}
                >
                  {cat} ({count})
                </button>
              )
            })}
          </div>
        )}

        {/* ── Results count ────────────────────────────────── */}
        {(search || activeCategory) && (
          <p className="text-[12px] text-zinc-400 mb-3">
            Menampilkan {filtered.length} produk
            {inStockCount < filtered.length && ` · ${filtered.length - inStockCount} habis`}
            {activeCategory && ` dalam "${activeCategory}"`}
          </p>
        )}

        {/* ── Product grid ─────────────────────────────────── */}
        {filtered.length === 0 ? (
          <div className="text-center py-16">
            <Search className="w-10 h-10 text-zinc-200 mx-auto mb-3" />
            <p className="text-zinc-400 text-sm font-medium">
              Tidak ada produk yang cocok
            </p>
            <button
              onClick={() => { setSearch(''); setActiveCategory(null) }}
              className="mt-2 text-[12px] text-zinc-500 hover:text-zinc-900 underline-offset-2 hover:underline"
            >
              Reset filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {filtered.map((p) => <ProductCard key={p.id} p={p} />)}
          </div>
        )}

        {/* ── Footer ───────────────────────────────────────── */}
        <footer className="text-center text-[11px] text-zinc-400 pt-8 border-t border-zinc-200 mt-8">
          <p>Harga dapat berubah sewaktu-waktu</p>
          {waNumber && (
            <a
              href={`https://wa.me/${waNumber.replace(/\D/g, '')}`}
              className="inline-block mt-2 px-4 py-2 bg-green-600 text-white rounded-xl text-[12px] font-semibold hover:bg-green-700 transition-colors"
            >
              Pesan via WhatsApp
            </a>
          )}
        </footer>
      </div>
    </div>
  )
}
