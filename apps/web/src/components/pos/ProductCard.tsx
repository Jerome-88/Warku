'use client'

import { memo } from 'react'
import { StockBadge } from './StockBadge'
import { formatRupiah } from '@/lib/utils'

export interface POSProduct {
  id: string
  name: string
  unit: string
  currentStock: number
  minStock: number
  stockStatus: 'OK' | 'LOW' | 'EMPTY'
  prices: Array<{ tier: string; price: number; minQty: number; isActive: boolean }>
  imageUrl?: string | null
  description?: string | null
  category?: { name: string } | null
}

interface Props {
  product: POSProduct
  pricingTier: 'RETAIL' | 'GROSIR' | 'MEMBER'
  inCart: boolean
  cartQty?: number
  onAdd: () => void
}

const CATEGORY_EMOJI: [string, string][] = [
  ['beras', '🌾'], ['minyak', '🫙'], ['gula', '🍬'], ['telur', '🥚'],
  ['tepung', '🌾'], ['sabun', '🧼'], ['snack', '🍿'], ['minuman', '🥤'],
  ['bumbu', '🌶️'], ['susu', '🥛'], ['rokok', '🚬'],
]
const DEFAULT_EMOJI = '🛒'

function getCategoryEmoji(category?: string | null): string {
  if (!category) return DEFAULT_EMOJI
  const key = category.toLowerCase()
  const found = CATEGORY_EMOJI.find(([k]) => key.includes(k))
  return found ? (found[1] ?? DEFAULT_EMOJI) : DEFAULT_EMOJI
}

export const ProductCard = memo(function ProductCard({ product, pricingTier, inCart, cartQty, onAdd }: Props) {
  const disabled = product.currentStock <= 0
  const activePrices = product.prices.filter((p) => p.isActive)
  const tierPrice = activePrices.find((p) => p.tier === pricingTier)
    ?? activePrices.find((p) => p.tier === 'RETAIL')
  const price = tierPrice ? Number(tierPrice.price) : 0

  return (
    <button
      onClick={onAdd}
      disabled={disabled}
      className={[
        'pos-button relative flex flex-col w-full text-left rounded-xl border-2 transition-all duration-100 overflow-hidden',
        inCart
          ? 'border-emerald-500 bg-emerald-50 shadow-sm shadow-emerald-100'
          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50',
        disabled ? 'opacity-50 cursor-not-allowed' : 'active:scale-[0.97]',
      ].join(' ')}
    >
      {/* Cart qty badge */}
      {inCart && cartQty && (
        <span className="absolute top-1.5 right-1.5 z-10 min-w-[18px] h-[18px] bg-emerald-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1">
          {cartQty}
        </span>
      )}

      {/* Image / emoji area */}
      <div className={`flex items-center justify-center h-14 text-3xl rounded-t-[10px] ${inCart ? 'bg-emerald-100' : 'bg-slate-100'}`}>
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        ) : (
          getCategoryEmoji(product.category?.name)
        )}
      </div>

      {/* Info */}
      <div className="px-2 py-1.5 flex-1 flex flex-col gap-0.5">
        <p className="text-[11px] font-semibold text-slate-800 line-clamp-2 leading-tight">
          {product.name}
        </p>
        <p className={`text-[12px] font-bold leading-none ${inCart ? 'text-emerald-700' : 'text-slate-900'}`}>
          {price ? formatRupiah(price) : '—'}
        </p>
        <StockBadge
          stock={product.currentStock}
          minStock={product.minStock}
          unit={product.unit}
        />
      </div>
    </button>
  )
})
