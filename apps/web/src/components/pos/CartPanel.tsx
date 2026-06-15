'use client'

import { useState, useEffect, useRef } from 'react'
import { ShoppingBag, User, X } from 'lucide-react'
import { useCartStore } from '@/stores/cart.store'
import { formatRupiah } from '@/lib/utils'
import { api } from '@/lib/api'
import { CartItem } from './CartItem'
import { PaymentModal } from './PaymentModal'

const TIERS = [
  { id: 'RETAIL', label: 'Retail' },
  { id: 'GROSIR', label: 'Grosir' },
  { id: 'MEMBER', label: 'Member' },
] as const

interface Customer {
  id: string
  name: string
  phone: string | null
  customerType: 'RETAIL' | 'GROSIR' | 'MEMBER'
  loyaltyPoints?: number
  kasbonBalance?: number
}

interface Props {
  shiftId: string
}

export function CartPanel({ shiftId }: Props) {
  const {
    items, updateQty, removeItem, setItemDiscount,
    cartDiscount, setCartDiscount,
    pricingTier, setPricingTier,
    setCustomer,
    subtotal, total,
  } = useCartStore()

  const [showPayment, setShowPayment] = useState(false)
  const [customerQ, setCustomerQ] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [showDrop, setShowDrop] = useState(false)
  const [showCustomerSearch, setShowCustomerSearch] = useState(false)
  const timer = useRef<NodeJS.Timeout | null>(null)

  useEffect(() => {
    if (customerQ.length < 2) { setCustomers([]); return }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        const res = await api.get(`/customers?q=${encodeURIComponent(customerQ)}&limit=5`)
        setCustomers(res.data.items ?? [])
        setShowDrop(true)
      } catch { /* ignore */ }
    }, 300)
  }, [customerQ])

  async function selectCustomer(c: Customer) {
    setSelectedCustomer(c)
    setPricingTier(c.customerType)
    setCustomerQ(c.name)
    setShowDrop(false)
    setShowCustomerSearch(false)

    // Fetch full details (loyalty points + kasbon balance)
    try {
      const [detail, kasbon] = await Promise.all([
        api.get(`/customers/${c.id}`),
        api.get(`/customers/${c.id}/kasbon`),
      ])
      setCustomer({
        id: c.id,
        name: c.name,
        phone: c.phone,
        loyaltyPoints: detail.data.loyaltyPoints ?? 0,
        kasbonBalance: kasbon.data.balance ?? 0,
        customerType: c.customerType,
      })
    } catch {
      setCustomer({
        id: c.id, name: c.name, phone: c.phone,
        loyaltyPoints: 0, kasbonBalance: 0, customerType: c.customerType,
      })
    }
  }

  function clearCustomer() {
    setSelectedCustomer(null)
    setCustomerQ('')
    setPricingTier('RETAIL')
    setCustomer(null)
  }

  const itemCount = items.reduce((s, i) => s + i.qty, 0)

  return (
    <div className="flex flex-col h-full bg-white">
      {/* ── Header ────────────────────────────────── */}
      <div className="px-3 pt-3 pb-2 space-y-2 border-b border-slate-100">
        {/* Title + count */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <ShoppingBag className="w-4 h-4 text-slate-500" />
            <span className="text-[13px] font-bold text-slate-800">Keranjang</span>
            {itemCount > 0 && (
              <span className="text-[10px] font-bold bg-slate-900 text-white rounded-full px-1.5 py-0.5 leading-none">
                {itemCount}
              </span>
            )}
          </div>
          {items.length > 0 && (
            <button
              onClick={() => useCartStore.getState().clear()}
              className="text-[10px] text-slate-400 hover:text-red-500 transition-colors"
            >
              Hapus semua
            </button>
          )}
        </div>

        {/* Customer row */}
        {selectedCustomer ? (
          <div className="flex items-start gap-2 px-2.5 py-1.5 bg-blue-50 border border-blue-200 rounded-lg">
            <User className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-semibold text-blue-800 truncate">{selectedCustomer.name}</p>
              {(selectedCustomer.loyaltyPoints ?? 0) > 0 && (
                <p className="text-[9px] text-purple-600 font-bold">
                  ★ {selectedCustomer.loyaltyPoints} poin
                </p>
              )}
            </div>
            <button onClick={clearCustomer} className="text-blue-400 hover:text-blue-700 shrink-0">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowCustomerSearch((v) => !v)}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 border border-dashed border-slate-300 rounded-lg text-[11px] text-slate-400 hover:border-slate-400 hover:text-slate-600 transition-colors"
          >
            <User className="w-3.5 h-3.5" />
            Pilih pelanggan (opsional)
          </button>
        )}

        {/* Customer search dropdown */}
        {showCustomerSearch && !selectedCustomer && (
          <div className="relative">
            <input
              type="text"
              value={customerQ}
              onChange={(e) => setCustomerQ(e.target.value)}
              placeholder="Cari nama..."
              autoFocus
              className="w-full text-[12px] border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-slate-900"
            />
            {showDrop && customers.length > 0 && (
              <div className="absolute z-20 w-full bg-white border border-slate-200 rounded-xl mt-1 shadow-xl max-h-40 overflow-y-auto">
                {customers.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => selectCustomer(c)}
                    className="w-full text-left px-3 py-2 hover:bg-slate-50 border-b border-slate-50 last:border-0"
                  >
                    <p className="text-[12px] font-semibold text-slate-800">{c.name}</p>
                    {c.phone && <p className="text-[10px] text-slate-400">{c.phone}</p>}
                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded ${
                      c.customerType === 'MEMBER' ? 'bg-purple-100 text-purple-700'
                      : c.customerType === 'GROSIR' ? 'bg-blue-100 text-blue-700'
                      : 'bg-slate-100 text-slate-600'
                    }`}>{c.customerType}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Pricing tier toggle */}
        <div className="flex gap-1">
          {TIERS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setPricingTier(id)}
              className={[
                'pos-button flex-1 py-1 text-[11px] font-bold rounded-lg transition-colors',
                pricingTier === id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-500 hover:bg-slate-200',
              ].join(' ')}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Items list ────────────────────────────── */}
      <div className="flex-1 overflow-y-auto overscroll-contain">
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-slate-300 gap-2">
            <ShoppingBag className="w-12 h-12" />
            <p className="text-[12px] font-medium">Keranjang kosong</p>
            <p className="text-[10px]">Tap produk untuk tambah</p>
          </div>
        ) : (
          items.map((item) => (
            <CartItem
              key={item.productId}
              item={item}
              onQty={(qty) => updateQty(item.productId, qty)}
              onRemove={() => removeItem(item.productId)}
              onDiscount={(amt) => setItemDiscount(item.productId, amt)}
            />
          ))
        )}
      </div>

      {/* ── Footer: totals + pay button ───────────── */}
      <div className="border-t border-slate-200 px-3 pt-2 pb-3 space-y-1.5">
        {items.length > 0 && (
          <>
            <div className="flex justify-between text-[12px] text-slate-500">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatRupiah(subtotal())}</span>
            </div>

            {/* Cart discount */}
            <div className="flex items-center justify-between">
              <span className="text-[12px] text-slate-500">Diskon transaksi</span>
              <input
                type="number"
                min={0}
                value={cartDiscount || ''}
                onChange={(e) => setCartDiscount(Number(e.target.value))}
                placeholder="0"
                className="w-24 text-right text-[12px] border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:border-slate-900"
              />
            </div>

            {/* Total */}
            <div className="flex justify-between items-center pt-1 border-t border-slate-100">
              <span className="text-sm font-bold text-slate-900">Total</span>
              <span className="text-lg font-extrabold text-slate-900 tabular-nums">
                {formatRupiah(total())}
              </span>
            </div>
          </>
        )}

        {/* Pay button */}
        <button
          onClick={() => setShowPayment(true)}
          disabled={items.length === 0}
          className="pos-button w-full py-3.5 bg-slate-900 text-white rounded-xl font-bold text-sm disabled:opacity-40 hover:bg-slate-800 transition-colors mt-1"
        >
          {items.length === 0 ? 'Keranjang Kosong' : `Bayar  ${formatRupiah(total())}`}
        </button>
      </div>

      {showPayment && (
        <PaymentModal
          shiftId={shiftId}
          onClose={() => setShowPayment(false)}
        />
      )}
    </div>
  )
}
