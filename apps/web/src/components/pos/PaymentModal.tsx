'use client'

import { useState, useEffect, useRef } from 'react'
import { X, Banknote, QrCode, Building2, CreditCard, Printer, MessageCircle, ChevronRight, Star } from 'lucide-react'
import { useCartStore } from '@/stores/cart.store'
import { useAuthStore } from '@/stores/auth.store'
import { formatRupiah } from '@/lib/utils'
import { api } from '@/lib/api'

interface Props {
  shiftId: string
  onClose: () => void
}

interface Customer {
  id: string
  name: string
  phone: string | null
  kasbonBalance: number
}

type PayMethod = 'CASH' | 'QRIS' | 'TRANSFER' | 'KASBON'

const CASH_PRESETS = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000]

const METHODS: { id: PayMethod; label: string; icon: React.ElementType }[] = [
  { id: 'CASH',     label: 'Tunai',    icon: Banknote   },
  { id: 'QRIS',     label: 'QRIS',     icon: QrCode     },
  { id: 'TRANSFER', label: 'Transfer', icon: Building2  },
  { id: 'KASBON',   label: 'Kasbon',   icon: CreditCard },
]

export function PaymentModal({ shiftId, onClose }: Props) {
  const { items, total, cartDiscount, pricingTier, clear, customer: cartCustomer } = useCartStore()
  const user = useAuthStore((s) => s.user)
  const [method, setMethod] = useState<PayMethod>('CASH')
  const [tendered, setTendered] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [qrisToken, setQrisToken] = useState<string | null>(null)
  const [done, setDone] = useState<{ change: number; txId: string; loyaltyEarned?: number } | null>(null)

  // Loyalty points
  const [usePoints, setUsePoints] = useState(false)
  const [redeemPoints, setRedeemPoints] = useState(0)
  const pointsDiscount = redeemPoints * 100
  const maxPoints = cartCustomer?.loyaltyPoints ?? 0
  const maxRedeemable = Math.min(maxPoints, Math.floor(total() / 100)) // can't discount more than total

  // KASBON customer (only for KASBON method — cart customer used for others)
  const [customerQ, setCustomerQ] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [showDrop, setShowDrop] = useState(false)
  const timer = useRef<NodeJS.Timeout | null>(null)

  const baseTotal = total()
  const totalAmount = Math.max(0, baseTotal - pointsDiscount)
  const tenderedNum = Number(tendered)
  const change = tenderedNum - totalAmount

  useEffect(() => {
    if (method !== 'KASBON' || customerQ.length < 2) { setCustomers([]); return }
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      try {
        const res = await api.get(`/customers?q=${encodeURIComponent(customerQ)}&limit=5`)
        setCustomers(res.data.items ?? [])
        setShowDrop(true)
      } catch { /* ignore */ }
    }, 300)
  }, [customerQ, method])

  async function handlePay() {
    if (loading) return
    setError('')
    if (method === 'KASBON' && !selectedCustomer) { setError('Pilih pelanggan terlebih dahulu'); return }
    if (method === 'CASH' && tenderedNum < totalAmount) { setError('Uang diterima kurang'); return }
    setLoading(true)
    try {
      const customerId =
        method === 'KASBON' ? selectedCustomer!.id : cartCustomer?.id ?? undefined

      const res = await api.post('/transactions', {
        shiftId,
        pricingTier,
        items: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          unitPrice: i.overridePrice ?? i.unitPrice,
          discountAmount: i.discountAmount,
          ...(i.overridePrice !== undefined && { overridePrice: i.overridePrice }),
        })),
        discountAmount: cartDiscount,
        redeemPoints: usePoints && customerId ? redeemPoints : 0,
        paymentMethod: method,
        kasirId: user?.id,
        ...(customerId && { customerId }),
        ...(method === 'CASH' && { cashTendered: tenderedNum }),
      })

      if (res.data.status === 'AWAITING_PAYMENT') {
        setQrisToken(res.data.qris?.token ?? res.data.qrisToken ?? null)
        setLoading(false)
        return
      }

      const earned = Math.floor(totalAmount / 1000)
      clear()
      setDone({
        change: method === 'CASH' ? Math.max(0, change) : 0,
        txId: res.data.transaction?.id ?? res.data.id,
        loyaltyEarned: cartCustomer ? earned : undefined,
      })
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setError(msg ?? 'Transaksi gagal, coba lagi')
    } finally {
      setLoading(false)
    }
  }

  // ── Done screen ────────────────────────────────────────────────
  if (done) {
    const waText = encodeURIComponent(`Terima kasih telah berbelanja!\nTotal: ${formatRupiah(totalAmount)}\nNo: #${done.txId.slice(0, 8).toUpperCase()}`)
    return (
      <Backdrop>
        <div className="bg-white rounded-2xl w-full max-w-sm p-8 text-center">
          <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-8 h-8 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-slate-900 mb-1">Pembayaran Berhasil</h2>
          {method === 'CASH' && done.change > 0 && (
            <p className="text-slate-500 mb-1">
              Kembalian: <span className="font-bold text-slate-900">{formatRupiah(done.change)}</span>
            </p>
          )}
          {method === 'KASBON' && selectedCustomer && (
            <p className="text-sm text-slate-500 mb-1">
              Kasbon: <span className="font-semibold">{selectedCustomer.name}</span>
            </p>
          )}
          {done.loyaltyEarned != null && done.loyaltyEarned > 0 && (
            <div className="flex items-center justify-center gap-1.5 bg-purple-50 border border-purple-200 rounded-xl px-4 py-2 mt-2">
              <Star className="w-3.5 h-3.5 text-purple-600 fill-purple-600" />
              <p className="text-[12px] text-purple-700 font-semibold">
                +{done.loyaltyEarned} poin loyalty diperoleh
              </p>
            </div>
          )}
          <p className="text-xs text-slate-400 mt-2 mb-6">#{done.txId.slice(0, 8).toUpperCase()}</p>

          <div className="grid grid-cols-2 gap-2 mb-3">
            <a
              href={`/pos/receipt/${done.txId}`}
              className="flex items-center justify-center gap-1.5 py-2.5 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              <Printer className="w-4 h-4" />
              Struk
            </a>
            <a
              href={`https://wa.me/?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-1.5 py-2.5 bg-green-600 rounded-xl text-sm font-medium text-white hover:bg-green-700"
            >
              <MessageCircle className="w-4 h-4" />
              Kirim WA
            </a>
          </div>
          <button
            onClick={onClose}
            className="pos-button w-full py-3 bg-slate-900 text-white rounded-xl font-bold text-sm"
          >
            Transaksi Baru
          </button>
        </div>
      </Backdrop>
    )
  }

  // ── Payment form ────────────────────────────────────────────────
  return (
    <Backdrop>
      <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Pembayaran</h2>
          <button onClick={onClose} className="pos-button text-slate-400 hover:text-slate-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Amount */}
        <div className="px-5 pt-5 pb-4 text-center border-b border-slate-100">
          <p className="text-[11px] text-slate-400 uppercase tracking-wide mb-0.5">Total Bayar</p>
          <p className="text-4xl font-extrabold text-slate-900 tabular-nums">{formatRupiah(totalAmount)}</p>
        </div>

        {/* Method tabs */}
        <div className="flex border-b border-slate-100">
          {METHODS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { setMethod(id); setError(''); setQrisToken(null) }}
              className={[
                'pos-button flex-1 flex flex-col items-center gap-1 py-3 text-[11px] font-semibold transition-colors',
                method === id
                  ? 'text-slate-900 border-b-2 border-slate-900 -mb-px'
                  : 'text-slate-400 hover:text-slate-600',
              ].join(' ')}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="px-5 py-4 space-y-3 max-h-[45vh] overflow-y-auto">
          {/* ── Loyalty points section (if customer has points) ── */}
          {cartCustomer && maxPoints > 0 && method !== 'KASBON' && (
            <div className="bg-purple-50 border border-purple-200 rounded-xl px-3 py-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-purple-600 fill-purple-600" />
                  <span className="text-[12px] font-bold text-purple-800">
                    {maxPoints} poin tersedia
                  </span>
                  <span className="text-[10px] text-purple-500">
                    (= {formatRupiah(maxPoints * 100)})
                  </span>
                </div>
                <button
                  onClick={() => {
                    setUsePoints((v) => {
                      if (!v) setRedeemPoints(Math.min(maxPoints, maxRedeemable))
                      else setRedeemPoints(0)
                      return !v
                    })
                  }}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg transition-colors ${
                    usePoints
                      ? 'bg-purple-600 text-white'
                      : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
                  }`}
                >
                  {usePoints ? 'Batal' : 'Gunakan'}
                </button>
              </div>
              {usePoints && (
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="number"
                    min={0}
                    max={Math.min(maxPoints, maxRedeemable)}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(Math.min(Number(e.target.value), Math.min(maxPoints, maxRedeemable)))}
                    className="w-20 text-center text-[13px] font-bold border-2 border-purple-300 rounded-lg py-1 focus:outline-none focus:border-purple-600"
                  />
                  <span className="text-[11px] text-purple-700">
                    poin = diskon <span className="font-bold">{formatRupiah(redeemPoints * 100)}</span>
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Adjusted total if points used */}
          {usePoints && redeemPoints > 0 && (
            <div className="flex items-center justify-between bg-slate-50 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-[12px] text-slate-500">Total setelah poin</span>
              <span className="text-[16px] font-extrabold text-slate-900 tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
            </div>
          )}

          {/* QRIS */}
          {method === 'QRIS' && (
            qrisToken ? (
              <div className="text-center space-y-2">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mx-auto w-48 h-48 flex items-center justify-center">
                  <QrCode className="w-24 h-24 text-slate-300" />
                </div>
                <p className="text-xs text-slate-500 break-all font-mono">{qrisToken}</p>
                <p className="text-xs text-amber-600 font-medium">Menunggu konfirmasi Midtrans...</p>
              </div>
            ) : (
              <div className="text-center py-4 text-slate-500">
                <QrCode className="w-10 h-10 mx-auto mb-2 text-slate-300" />
                <p className="text-sm">Klik Konfirmasi untuk generate QR</p>
              </div>
            )
          )}

          {/* TRANSFER */}
          {method === 'TRANSFER' && (
            <div className="bg-slate-50 rounded-xl p-4 text-sm text-slate-600 space-y-1">
              <p className="font-semibold text-slate-800">Instruksi Transfer</p>
              <p>Pastikan bukti transfer sudah diterima sebelum konfirmasi.</p>
            </div>
          )}

          {/* CASH */}
          {method === 'CASH' && (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Uang Diterima
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  value={tendered}
                  onChange={(e) => setTendered(e.target.value)}
                  className="mt-1 w-full text-right text-2xl font-bold text-slate-900 border-2 border-slate-200 rounded-xl px-4 py-3 focus:outline-none focus:border-slate-900 bg-white"
                  placeholder="0"
                  autoFocus
                />
              </div>

              {/* Presets */}
              <div className="flex flex-wrap gap-1.5">
                {CASH_PRESETS.map((v) => (
                  <button
                    key={v}
                    onClick={() => setTendered(String(v))}
                    className="pos-button text-[11px] font-semibold px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    {formatRupiah(v)}
                  </button>
                ))}
                <button
                  onClick={() => setTendered(String(totalAmount))}
                  className="pos-button text-[11px] font-semibold px-2.5 py-1 bg-slate-800 text-white rounded-lg hover:bg-slate-700"
                >
                  Pas
                </button>
              </div>

              {/* Change */}
              {tenderedNum > 0 && (
                <div className={`flex items-center justify-between rounded-xl px-4 py-3 ${
                  change >= 0 ? 'bg-emerald-50 border border-emerald-200' : 'bg-red-50 border border-red-200'
                }`}>
                  <span className="text-sm font-medium text-slate-600">Kembalian</span>
                  <span className={`text-xl font-extrabold tabular-nums ${change >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {formatRupiah(Math.max(0, change))}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* KASBON */}
          {method === 'KASBON' && (
            <div className="space-y-2">
              <label className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Pilih Pelanggan
              </label>
              {selectedCustomer ? (
                <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-xl">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{selectedCustomer.name}</p>
                    {selectedCustomer.phone && <p className="text-xs text-slate-500">{selectedCustomer.phone}</p>}
                    {selectedCustomer.kasbonBalance > 0 && (
                      <p className="text-xs text-orange-600 font-medium">
                        Kasbon: {formatRupiah(selectedCustomer.kasbonBalance)}
                      </p>
                    )}
                  </div>
                  <button onClick={() => { setSelectedCustomer(null); setCustomerQ('') }} className="text-xs text-slate-400 hover:text-slate-700">
                    <ChevronRight className="w-4 h-4 rotate-180" />
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <input
                    type="text"
                    value={customerQ}
                    onChange={(e) => setCustomerQ(e.target.value)}
                    placeholder="Cari nama atau nomor HP..."
                    autoFocus
                    className="w-full border-2 border-slate-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:border-slate-900"
                  />
                  {showDrop && customers.length > 0 && (
                    <div className="absolute z-10 w-full bg-white border border-slate-200 rounded-xl mt-1 shadow-xl overflow-hidden max-h-44 overflow-y-auto">
                      {customers.map((c) => (
                        <button
                          key={c.id}
                          onClick={() => { setSelectedCustomer(c); setCustomerQ(c.name); setShowDrop(false) }}
                          className="w-full text-left px-4 py-2.5 hover:bg-slate-50 border-b border-slate-50 last:border-0"
                        >
                          <p className="text-sm font-medium text-slate-900">{c.name}</p>
                          {c.phone && <p className="text-xs text-slate-400">{c.phone}</p>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Error */}
        {error && (
          <div className="mx-5 mb-2 py-2 px-3 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-xs text-red-600 font-medium">{error}</p>
          </div>
        )}

        {/* Confirm button */}
        {!qrisToken && (
          <div className="px-5 pb-5">
            <button
              onClick={handlePay}
              disabled={
                loading ||
                (method === 'CASH' && tenderedNum < totalAmount) ||
                (method === 'KASBON' && !selectedCustomer)
              }
              className="pos-button w-full py-4 bg-slate-900 text-white rounded-xl font-bold text-base disabled:opacity-40"
            >
              {loading ? 'Memproses...' : 'Konfirmasi Bayar'}
            </button>
          </div>
        )}
      </div>
    </Backdrop>
  )
}

function Backdrop({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      {children}
    </div>
  )
}
