'use client'

import { useState } from 'react'
import { Minus, Plus, Trash2, ShoppingCart, Tag } from 'lucide-react'
import { useCartStore } from '@/stores/cart.store'
import { useShiftStore } from '@/stores/shift.store'
import { useAuthStore } from '@/stores/auth.store'
import { formatRupiah } from '@/lib/utils'
import { PaymentModal } from './PaymentModal'

const TIERS = ['RETAIL', 'GROSIR', 'MEMBER'] as const

export function CartPanel() {
  const {
    items, updateQty, removeItem, subtotal, total,
    cartDiscount, setCartDiscount,
    pricingTier, setPricingTier,
    setItemDiscount,
  } = useCartStore()
  const shift = useShiftStore((s) => s.shift)
  const user = useAuthStore((s) => s.user)
  const [showPayment, setShowPayment] = useState(false)
  const [expandDiscount, setExpandDiscount] = useState<string | null>(null)

  return (
    <div className="flex flex-col h-full">
      {/* Header + pricing tier */}
      <div className="px-3 py-2 border-b border-zinc-100 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ShoppingCart className="w-4 h-4 text-zinc-600" />
            <span className="text-sm font-semibold text-zinc-800">Keranjang</span>
          </div>
          {user && <span className="text-xs text-zinc-400">{user.name}</span>}
        </div>
        {/* Pricing tier selector */}
        <div className="flex gap-1">
          {TIERS.map((t) => (
            <button
              key={t}
              onClick={() => setPricingTier(t)}
              className={`flex-1 py-1 text-xs font-medium rounded transition-colors ${
                pricingTier === t
                  ? 'bg-zinc-900 text-white'
                  : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {/* Cart items */}
      <div className="flex-1 overflow-y-auto">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-zinc-300 gap-2">
            <ShoppingCart className="w-10 h-10" />
            <p className="text-sm">Keranjang kosong</p>
          </div>
        ) : (
          <div className="divide-y divide-zinc-100">
            {items.map((item) => (
              <div key={item.productId} className="px-3 py-2.5">
                <div className="flex items-start justify-between gap-2 mb-1.5">
                  <span className="text-sm font-medium text-zinc-800 leading-tight flex-1">
                    {item.name}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() =>
                        setExpandDiscount(expandDiscount === item.productId ? null : item.productId)
                      }
                      className="text-zinc-300 hover:text-orange-500 transition-colors"
                      title="Diskon item"
                    >
                      <Tag className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => removeItem(item.productId)}
                      className="text-zinc-300 hover:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateQty(item.productId, item.qty - 1)}
                      className="pos-button w-6 h-6 rounded-full bg-zinc-100 flex items-center justify-center hover:bg-zinc-200 text-zinc-700"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="text-sm font-bold w-6 text-center">{item.qty}</span>
                    <button
                      onClick={() => updateQty(item.productId, item.qty + 1)}
                      className="pos-button w-6 h-6 rounded-full bg-zinc-100 flex items-center justify-center hover:bg-zinc-200 text-zinc-700"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <span className="text-xs text-zinc-400">{item.unit}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-zinc-900">
                      {formatRupiah((item.unitPrice - item.discountAmount) * item.qty)}
                    </p>
                    {item.discountAmount > 0 && (
                      <p className="text-xs text-zinc-400 line-through">
                        {formatRupiah(item.unitPrice * item.qty)}
                      </p>
                    )}
                  </div>
                </div>
                {/* Item discount inline */}
                {expandDiscount === item.productId && (
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-zinc-500 shrink-0">Diskon item (Rp):</span>
                    <input
                      type="number"
                      min={0}
                      max={item.unitPrice}
                      value={item.discountAmount || ''}
                      onChange={(e) => setItemDiscount(item.productId, Number(e.target.value))}
                      className="flex-1 text-right text-xs border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                      placeholder="0"
                      autoFocus
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Totals + payment */}
      <div className="border-t border-zinc-200 p-3 space-y-2">
        {items.length > 0 && (
          <>
            <div className="flex justify-between text-sm text-zinc-500">
              <span>Subtotal</span>
              <span>{formatRupiah(subtotal())}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm text-zinc-500">Diskon transaksi</span>
              <input
                type="number"
                min={0}
                value={cartDiscount || ''}
                onChange={(e) => setCartDiscount(Number(e.target.value))}
                className="w-28 text-right text-sm border rounded px-2 py-1 focus:outline-none focus:ring-1 focus:ring-zinc-900"
                placeholder="0"
              />
            </div>
            <div className="flex justify-between font-bold text-lg border-t pt-2">
              <span>Total</span>
              <span className="text-zinc-900">{formatRupiah(total())}</span>
            </div>
          </>
        )}

        <button
          onClick={() => setShowPayment(true)}
          disabled={items.length === 0 || !shift}
          className="pos-button w-full py-3.5 bg-zinc-900 text-white rounded-xl font-semibold text-base disabled:opacity-40 hover:bg-zinc-800 transition-colors"
        >
          Bayar
        </button>

        {!shift && (
          <p className="text-xs text-center text-red-500">Buka shift terlebih dahulu</p>
        )}
      </div>

      {showPayment && shift && (
        <PaymentModal shift={shift} onClose={() => setShowPayment(false)} />
      )}
    </div>
  )
}
