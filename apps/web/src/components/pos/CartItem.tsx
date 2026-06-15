'use client'

import { useState, useRef, useEffect } from 'react'
import { Minus, Plus, Trash2, Tag, Pencil, AlertTriangle, X } from 'lucide-react'
import type { CartItem as CartItemType } from '@/stores/cart.store'
import { useCartStore } from '@/stores/cart.store'
import { formatRupiah } from '@/lib/utils'
import { api } from '@/lib/api'

interface Props {
  item: CartItemType
  onQty: (qty: number) => void
  onRemove: () => void
  onDiscount: (amount: number) => void
}

// ── Owner PIN dialog ──────────────────────────────────────────────────────────
function PinDialog({
  onSuccess,
  onCancel,
  warningText,
}: {
  onSuccess: () => void
  onCancel: () => void
  warningText: string
}) {
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus() }, [])

  async function verify() {
    if (pin.length !== 6) { setError('PIN harus 6 digit'); return }
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/check-owner-pin', { pin })
      onSuccess()
    } catch {
      setError('PIN owner salah. Coba lagi.')
      setPin('')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xs p-6">
        <div className="flex items-start gap-3 mb-4">
          <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5 text-amber-600" />
          </div>
          <div>
            <h3 className="font-bold text-slate-900 text-sm">Verifikasi Owner</h3>
            <p className="text-[11px] text-slate-500 mt-0.5">{warningText}</p>
          </div>
        </div>

        <label className="block text-[10px] font-semibold text-slate-500 uppercase tracking-wide mb-1">
          PIN Owner (6 digit)
        </label>
        <input
          ref={inputRef}
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
          onKeyDown={(e) => { if (e.key === 'Enter') verify() }}
          className="w-full text-center text-2xl font-bold tracking-[0.5em] border-2 border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:border-slate-900 mb-2"
          placeholder="••••••"
        />
        {error && <p className="text-xs text-red-500 mb-2">{error}</p>}

        <div className="flex gap-2 mt-3">
          <button
            onClick={onCancel}
            className="flex-1 py-2.5 border border-slate-200 rounded-xl text-sm text-slate-600 hover:bg-slate-50 font-medium"
          >
            Batal
          </button>
          <button
            onClick={verify}
            disabled={loading || pin.length !== 6}
            className="flex-1 py-2.5 bg-slate-900 text-white rounded-xl text-sm font-bold disabled:opacity-40"
          >
            {loading ? '...' : 'Konfirmasi'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Cart Item ─────────────────────────────────────────────────────────────────
export function CartItem({ item, onQty, onRemove, onDiscount }: Props) {
  const { setItemOverridePrice, setItemHppHint } = useCartStore()

  const [showDiscount, setShowDiscount] = useState(false)
  const [editingPrice, setEditingPrice] = useState(false)
  const [priceInput, setPriceInput] = useState('')
  const [hppLoading, setHppLoading] = useState(false)
  const [pendingOverride, setPendingOverride] = useState<number | null>(null)
  const [showPin, setShowPin] = useState(false)
  const priceInputRef = useRef<HTMLInputElement>(null)

  const effectivePrice = item.overridePrice ?? item.unitPrice
  const subtotal = (effectivePrice - item.discountAmount) * item.qty
  const hpp = item.hppHint ?? null
  const margin = hpp && priceInput
    ? ((Number(priceInput) - hpp) / Number(priceInput)) * 100
    : null
  const belowHpp = hpp !== null && Number(priceInput) < hpp

  async function openPriceEdit() {
    setEditingPrice(true)
    setPriceInput(String(effectivePrice))
    setTimeout(() => priceInputRef.current?.select(), 0)

    // Fetch HPP lazily if not yet cached
    if (item.hppHint === undefined) {
      setHppLoading(true)
      try {
        const res = await api.get(`/products/${item.productId}/hpp`)
        setItemHppHint(item.productId, res.data.hppPrice ?? null)
      } catch { /* ignore */ }
      finally { setHppLoading(false) }
    }
  }

  function commitPriceEdit() {
    const newPrice = Number(priceInput)
    if (!newPrice || newPrice <= 0 || newPrice === effectivePrice) {
      setEditingPrice(false)
      return
    }
    if (hpp !== null && newPrice < hpp) {
      // Below HPP — require owner PIN
      setPendingOverride(newPrice)
      setShowPin(true)
    } else {
      setItemOverridePrice(item.productId, newPrice === item.unitPrice ? undefined : newPrice)
      setEditingPrice(false)
    }
  }

  function cancelPriceEdit() {
    setEditingPrice(false)
    setPriceInput('')
  }

  return (
    <>
      <div className="px-3 py-2 border-b border-slate-100 last:border-0">
        {/* Row 1: name + actions */}
        <div className="flex items-start gap-1 mb-1.5">
          <p className="flex-1 text-[11px] font-semibold text-slate-800 leading-tight line-clamp-2">
            {item.name}
          </p>
          <div className="flex items-center gap-0.5 shrink-0 ml-1">
            <button
              onClick={() => setShowDiscount((v) => !v)}
              className={`pos-button p-1 rounded transition-colors ${
                showDiscount || item.discountAmount > 0
                  ? 'text-orange-500 bg-orange-50'
                  : 'text-slate-300 hover:text-orange-400'
              }`}
              title="Diskon item"
            >
              <Tag className="w-3 h-3" />
            </button>
            <button
              onClick={onRemove}
              className="pos-button p-1 rounded text-slate-300 hover:text-red-500 transition-colors"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Row 2: qty stepper + price */}
        <div className="flex items-center justify-between">
          {/* Qty stepper */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onQty(item.qty - 1)}
              className="pos-button w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
            >
              <Minus className="w-3 h-3" />
            </button>
            <span className="text-sm font-bold text-slate-900 w-5 text-center tabular-nums">
              {item.qty}
            </span>
            <button
              onClick={() => onQty(item.qty + 1)}
              className="pos-button w-6 h-6 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-700"
            >
              <Plus className="w-3 h-3" />
            </button>
            <span className="text-[10px] text-slate-400">{item.unit}</span>
          </div>

          {/* Price — tap to edit */}
          <div className="text-right">
            {editingPrice ? (
              <div className="flex items-center gap-1">
                <input
                  ref={priceInputRef}
                  type="number"
                  min={1}
                  value={priceInput}
                  onChange={(e) => setPriceInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitPriceEdit()
                    if (e.key === 'Escape') cancelPriceEdit()
                  }}
                  onBlur={commitPriceEdit}
                  className={`w-28 text-right text-[12px] font-bold border-2 rounded-lg px-2 py-0.5 focus:outline-none ${
                    belowHpp
                      ? 'border-red-400 text-red-600 bg-red-50'
                      : 'border-slate-900 text-slate-900 bg-white'
                  }`}
                />
                <button onMouseDown={cancelPriceEdit} className="text-slate-400 hover:text-slate-700">
                  <X className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                onClick={openPriceEdit}
                className="group flex items-center gap-1 justify-end"
                title="Tap untuk ubah harga"
              >
                <p className={`text-[12px] font-bold tabular-nums ${
                  item.overridePrice !== undefined ? 'text-blue-600' : 'text-slate-900'
                }`}>
                  {formatRupiah(subtotal)}
                </p>
                <Pencil className="w-2.5 h-2.5 text-slate-300 group-hover:text-slate-500 transition-colors" />
              </button>
            )}

            {/* Per-unit price & margin info */}
            {editingPrice ? (
              <div className="text-[10px] mt-0.5">
                {hppLoading && <span className="text-slate-400">Memuat HPP...</span>}
                {!hppLoading && hpp !== null && priceInput && (
                  <span className={belowHpp ? 'text-red-500 font-semibold' : 'text-green-600'}>
                    {belowHpp ? '⚠ Di bawah HPP!' : `Margin ${margin?.toFixed(0)}%`}
                    <span className="text-slate-400 ml-1">HPP {formatRupiah(hpp)}</span>
                  </span>
                )}
              </div>
            ) : (
              <>
                {item.overridePrice !== undefined && (
                  <div className="flex items-center justify-end gap-1 mt-0.5">
                    <span className="text-[9px] font-bold bg-blue-100 text-blue-600 px-1 rounded">
                      edited
                    </span>
                    <span className="text-[10px] text-slate-400 line-through tabular-nums">
                      {formatRupiah(item.unitPrice * item.qty)}
                    </span>
                  </div>
                )}
                {item.discountAmount > 0 && item.overridePrice === undefined && (
                  <p className="text-[10px] text-slate-400 line-through tabular-nums">
                    {formatRupiah(item.unitPrice * item.qty)}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Discount input */}
        {showDiscount && (
          <div className="mt-1.5 flex items-center gap-2">
            <label className="text-[10px] text-slate-500 shrink-0">Diskon (Rp):</label>
            <input
              type="number"
              min={0}
              max={effectivePrice}
              value={item.discountAmount || ''}
              onChange={(e) => onDiscount(Number(e.target.value))}
              placeholder="0"
              autoFocus
              className="flex-1 text-right text-[11px] border border-slate-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-slate-900 bg-white"
            />
          </div>
        )}
      </div>

      {/* PIN dialog — outside of scroll container */}
      {showPin && pendingOverride !== null && (
        <PinDialog
          warningText={`Harga ${formatRupiah(pendingOverride)} di bawah HPP ${hpp ? formatRupiah(hpp) : '—'}. Otorisasi owner diperlukan.`}
          onSuccess={() => {
            setItemOverridePrice(item.productId, pendingOverride)
            setShowPin(false)
            setEditingPrice(false)
            setPendingOverride(null)
          }}
          onCancel={() => {
            setShowPin(false)
            setPendingOverride(null)
            setPriceInput(String(effectivePrice))
          }}
        />
      )}
    </>
  )
}
