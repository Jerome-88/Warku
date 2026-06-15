'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Search } from 'lucide-react'
import { api } from '@/lib/api'
import { attachBarcodeListener } from '@/lib/barcode-listener'
import { useCartStore } from '@/stores/cart.store'
import { formatRupiah } from '@/lib/utils'

interface Product {
  id: string
  name: string
  unit: string
  currentStock: number
  stockStatus: 'OK' | 'LOW' | 'EMPTY'
  prices: Array<{ tier: string; price: number; minQty: number; isActive: boolean }>
}

const STOCK_DOT: Record<string, string> = {
  OK: 'bg-green-500',
  LOW: 'bg-yellow-400',
  EMPTY: 'bg-red-500',
}

export function ProductSearch() {
  const [q, setQ] = useState('')
  const addItem = useCartStore((s) => s.addItem)
  const pricingTier = useCartStore((s) => s.pricingTier)
  const inputRef = useRef<HTMLInputElement>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['products', q],
    queryFn: async () => {
      const params = new URLSearchParams({ limit: '60' })
      if (q) params.set('q', q)
      const res = await api.get(`/products?${params}`)
      return res.data.items as Product[]
    },
    staleTime: 30_000,
  })

  const handleAdd = useCallback(
    (product: Product) => {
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
    },
    [addItem, pricingTier]
  )

  // Barcode scanner
  useEffect(() => {
    const detach = attachBarcodeListener(async (code) => {
      try {
        const res = await api.get(`/products/barcode/${encodeURIComponent(code)}`)
        handleAdd(res.data as Product)
      } catch {
        // barcode not found
      }
    })
    return detach
  }, [handleAdd])

  const products = data ?? []

  return (
    <div className="flex flex-col h-full">
      {/* Search bar */}
      <div className="p-3 border-b border-zinc-100">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Cari produk atau scan barcode..."
            className="w-full pl-9 pr-3 py-2.5 text-sm border rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 bg-zinc-50"
          />
        </div>
      </div>

      {/* Product grid */}
      <div className="flex-1 overflow-y-auto p-3">
        {isLoading ? (
          <div className="flex items-center justify-center h-32 text-zinc-400 text-sm">Memuat...</div>
        ) : products.length === 0 ? (
          <div className="flex items-center justify-center h-32 text-zinc-400 text-sm">
            Produk tidak ditemukan
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {products.map((p) => {
              const price = p.prices.find((pr) => pr.tier === pricingTier && pr.isActive)
                ?? p.prices.find((pr) => pr.tier === 'RETAIL' && pr.isActive)
              const disabled = p.currentStock <= 0

              return (
                <button
                  key={p.id}
                  onClick={() => handleAdd(p)}
                  disabled={disabled}
                  className={`pos-button text-left p-3 rounded-xl border transition-colors ${
                    disabled
                      ? 'opacity-40 cursor-not-allowed bg-zinc-50 border-zinc-200'
                      : 'bg-white border-zinc-200 hover:border-zinc-400 hover:bg-zinc-50 active:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1 mb-1">
                    <span className="text-xs font-medium text-zinc-800 line-clamp-2 leading-tight">
                      {p.name}
                    </span>
                    <span
                      className={`shrink-0 w-2 h-2 rounded-full mt-0.5 ${STOCK_DOT[p.stockStatus]}`}
                    />
                  </div>
                  <div className="text-xs font-bold text-zinc-900">
                    {price ? formatRupiah(Number(price.price)) : '—'}
                  </div>
                  <div className="text-[10px] text-zinc-400 mt-0.5">
                    Stok: {p.currentStock} {p.unit}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
