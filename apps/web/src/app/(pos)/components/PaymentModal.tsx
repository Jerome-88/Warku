'use client'

import { useState, useEffect, useRef } from 'react'
import { X, Banknote, QrCode, Building2, CreditCard, Printer } from 'lucide-react'
import { useCartStore } from '@/stores/cart.store'
import { useAuthStore } from '@/stores/auth.store'
import { formatRupiah } from '@/lib/utils'
import { api } from '@/lib/api'

interface Props {
  shift: { id: string }
  onClose: () => void
}

interface Customer {
  id: string
  name: string
  phone: string | null
  kasbonBalance: number
}

const CASH_SHORTCUTS = [10_000, 20_000, 50_000, 100_000, 200_000, 500_000]

type PayMethod = 'CASH' | 'QRIS' | 'TRANSFER' | 'KASBON'

export function PaymentModal({ shift, onClose }: Props) {
  const { items, total, cartDiscount, pricingTier, clear } = useCartStore()
  const user = useAuthStore((s) => s.user)
  const [method, setMethod] = useState<PayMethod>('CASH')
  const [tendered, setTendered] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [qrisToken, setQrisToken] = useState<string | null>(null)
  const [done, setDone] = useState<{ change: number; transactionId: string } | null>(null)

  // KASBON customer search
  const [customerQ, setCustomerQ] = useState('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [showDropdown, setShowDropdown] = useState(false)
  const searchRef = useRef<NodeJS.Timeout | null>(null)

  const totalAmount = total()
  const change = tendered - totalAmount

  useEffect(() => {
    if (method !== 'KASBON' || customerQ.length < 2) {
      setCustomers([])
      return
    }
    if (searchRef.current) clearTimeout(searchRef.current)
    searchRef.current = setTimeout(async () => {
      try {
        const res = await api.get(`/customers?q=${encodeURIComponent(customerQ)}&limit=5`)
        setCustomers(res.data.items ?? [])
        setShowDropdown(true)
      } catch { /* ignore */ }
    }, 300)
  }, [customerQ, method])

  async function handlePay() {
    if (loading) return
    setError('')

    if (method === 'KASBON' && !selectedCustomer) {
      setError('Pilih pelanggan untuk kasbon')
      return
    }

    setLoading(true)
    try {
      const payload: Record<string, unknown> = {
        shiftId: shift.id,
        pricingTier,
        items: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          unitPrice: i.unitPrice,
          discountAmount: i.discountAmount,
        })),
        discountAmount: cartDiscount,
        paymentMethod: method,
        kasirId: user?.id,
        ...(method === 'CASH' && { cashTendered: tendered }),
        ...(method === 'KASBON' && { customerId: selectedCustomer!.id }),
      }

      const res = await api.post('/transactions', payload)

      if (res.data.status === 'AWAITING_PAYMENT') {
        setQrisToken(res.data.qris?.token ?? res.data.qrisToken ?? null)
        setLoading(false)
        return
      }

      setDone({ change: method === 'CASH' ? Math.max(0, change) : 0, transactionId: res.data.id })
      clear()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error
      setError(msg ?? 'Transaksi gagal')
    } finally {
      setLoading(false)
    }
  }

  if (done) {
    return (
      <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
        <div className="bg-white rounded-2xl p-8 max-w-sm w-full text-center">
          <div className="text-5xl mb-4">✅</div>
          <h2 className="text-xl font-bold mb-2">Pembayaran Berhasil</h2>
          {method === 'CASH' && done.change > 0 && (
            <p className="text-lg text-zinc-600 mb-4">
              Kembalian: <span className="font-bold text-zinc-900">{formatRupiah(done.change)}</span>
            </p>
          )}
          {method === 'KASBON' && selectedCustomer && (
            <p className="text-sm text-zinc-500 mb-4">
              Dicatat sebagai kasbon untuk{' '}
              <span className="font-semibold">{selectedCustomer.name}</span>
            </p>
          )}
          <div className="flex gap-2">
            <a
              href={`/pos/receipt/${done.transactionId}`}
              className="flex-1 flex items-center justify-center gap-2 py-3 border border-zinc-300 rounded-xl text-sm font-medium hover:bg-zinc-50"
            >
              <Printer className="w-4 h-4" />
              Struk
            </a>
            <button
              onClick={onClose}
              className="flex-1 py-3 bg-zinc-900 text-white rounded-xl font-semibold text-sm"
            >
              Transaksi Baru
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-5">
          <h2 className="text-lg font-bold">Pembayaran</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-700">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="text-3xl font-bold text-center mb-5">{formatRupiah(totalAmount)}</div>

        {/* Method selector — 2x2 grid */}
        <div className="grid grid-cols-2 gap-2 mb-5">
          {(['CASH', 'QRIS', 'TRANSFER', 'KASBON'] as PayMethod[]).map((m) => (
            <button
              key={m}
              onClick={() => { setMethod(m); setError('') }}
              className={`pos-button flex flex-col items-center gap-1 py-3 rounded-xl border-2 transition-colors ${
                method === m
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-200 text-zinc-600 hover:border-zinc-400'
              }`}
            >
              {m === 'CASH' && <Banknote className="w-5 h-5" />}
              {m === 'QRIS' && <QrCode className="w-5 h-5" />}
              {m === 'TRANSFER' && <Building2 className="w-5 h-5" />}
              {m === 'KASBON' && <CreditCard className="w-5 h-5" />}
              <span className="text-xs font-medium">{m}</span>
            </button>
          ))}
        </div>

        {/* QRIS token */}
        {qrisToken && (
          <div className="bg-zinc-50 rounded-xl p-4 text-center mb-4">
            <p className="text-sm text-zinc-600 mb-2">Scan QR untuk bayar</p>
            <p className="text-xs text-zinc-400 break-all">{qrisToken}</p>
            <p className="text-xs text-yellow-600 mt-2">Menunggu konfirmasi pembayaran...</p>
          </div>
        )}

        {/* Cash input */}
        {method === 'CASH' && !qrisToken && (
          <div className="space-y-3 mb-4">
            <label className="text-sm text-zinc-600">Uang diterima</label>
            <input
              type="number"
              value={tendered || ''}
              onChange={(e) => setTendered(Number(e.target.value))}
              className="w-full text-right text-2xl font-bold border-2 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-zinc-900"
              placeholder="0"
              autoFocus
            />
            <div className="flex gap-2 flex-wrap">
              {CASH_SHORTCUTS.map((v) => (
                <button
                  key={v}
                  onClick={() => setTendered(v)}
                  className="pos-button text-xs px-3 py-1.5 bg-zinc-100 rounded-lg hover:bg-zinc-200"
                >
                  {formatRupiah(v)}
                </button>
              ))}
              <button
                onClick={() => setTendered(totalAmount)}
                className="pos-button text-xs px-3 py-1.5 bg-zinc-800 text-white rounded-lg hover:bg-zinc-700"
              >
                Pas
              </button>
            </div>
            {tendered > 0 && (
              <div className="flex justify-between text-sm font-medium">
                <span className="text-zinc-600">Kembalian</span>
                <span className={change < 0 ? 'text-red-500' : 'text-green-600 font-bold'}>
                  {formatRupiah(Math.max(0, change))}
                </span>
              </div>
            )}
          </div>
        )}

        {/* KASBON customer search */}
        {method === 'KASBON' && !qrisToken && (
          <div className="space-y-2 mb-4">
            <label className="text-sm text-zinc-600">Pelanggan (kasbon)</label>
            {selectedCustomer ? (
              <div className="flex items-center justify-between p-3 bg-blue-50 border border-blue-200 rounded-xl">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">{selectedCustomer.name}</p>
                  {selectedCustomer.phone && (
                    <p className="text-xs text-zinc-500">{selectedCustomer.phone}</p>
                  )}
                  {selectedCustomer.kasbonBalance > 0 && (
                    <p className="text-xs text-orange-600 font-medium">
                      Kasbon: {formatRupiah(selectedCustomer.kasbonBalance)}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => { setSelectedCustomer(null); setCustomerQ('') }}
                  className="text-xs text-zinc-400 hover:text-zinc-700"
                >
                  Ganti
                </button>
              </div>
            ) : (
              <div className="relative">
                <input
                  type="text"
                  value={customerQ}
                  onChange={(e) => setCustomerQ(e.target.value)}
                  placeholder="Cari nama atau nomor HP..."
                  className="w-full border-2 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  autoFocus
                />
                {showDropdown && customers.length > 0 && (
                  <div className="absolute z-10 w-full bg-white border border-zinc-200 rounded-xl mt-1 shadow-lg max-h-48 overflow-y-auto">
                    {customers.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSelectedCustomer(c)
                          setCustomerQ(c.name)
                          setShowDropdown(false)
                        }}
                        className="w-full text-left px-4 py-2.5 hover:bg-zinc-50 border-b border-zinc-100 last:border-0"
                      >
                        <p className="text-sm font-medium">{c.name}</p>
                        {c.phone && <p className="text-xs text-zinc-400">{c.phone}</p>}
                        {c.kasbonBalance > 0 && (
                          <p className="text-xs text-orange-500">Kasbon: {formatRupiah(c.kasbonBalance)}</p>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {customerQ.length > 1 && customers.length === 0 && (
                  <p className="text-xs text-zinc-400 mt-1.5 ml-1">Pelanggan tidak ditemukan</p>
                )}
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-500 mb-3 text-center">{error}</p>}

        {!qrisToken && (
          <button
            onClick={handlePay}
            disabled={
              loading ||
              (method === 'CASH' && tendered < totalAmount) ||
              (method === 'KASBON' && !selectedCustomer)
            }
            className="pos-button w-full py-4 bg-zinc-900 text-white rounded-xl font-bold text-lg disabled:opacity-40"
          >
            {loading ? 'Memproses...' : 'Konfirmasi Bayar'}
          </button>
        )}
      </div>
    </div>
  )
}
