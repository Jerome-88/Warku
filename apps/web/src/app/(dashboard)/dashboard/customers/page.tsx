'use client'

import { useState, useEffect, useCallback } from 'react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

type CustomerType = 'RETAIL' | 'GROSIR' | 'MEMBER'

interface Customer {
  id: string
  name: string
  phone: string | null
  address: string | null
  customerType: CustomerType
  notes: string | null
  loyaltyPoints: number
  isActive: boolean
}

interface KasbonRecord {
  id: string
  type: 'DEBIT' | 'CREDIT'
  amount: number
  notes: string | null
  createdAt: string
}

function kasbonBalance(records: KasbonRecord[]): number {
  return records.reduce((acc, r) => acc + (r.type === 'DEBIT' ? r.amount : -r.amount), 0)
}

const TYPE_BADGE: Record<CustomerType, string> = {
  RETAIL: 'bg-zinc-100 text-zinc-700',
  GROSIR: 'bg-blue-100 text-blue-700',
  MEMBER: 'bg-purple-100 text-purple-700',
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [showAdd, setShowAdd] = useState(false)
  const [editCustomer, setEditCustomer] = useState<Customer | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [kasbonMap, setKasbonMap] = useState<Record<string, KasbonRecord[]>>({})
  const [kasbonLoading, setKasbonLoading] = useState(false)
  const [paymentTarget, setPaymentTarget] = useState<Customer | null>(null)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get('/customers', { params: { q: search || undefined } })
      setCustomers(res.data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { fetchAll() }, [fetchAll])

  async function handleExpand(customer: Customer) {
    if (expandedId === customer.id) {
      setExpandedId(null)
      return
    }
    setExpandedId(customer.id)
    if (kasbonMap[customer.id]) return
    setKasbonLoading(true)
    try {
      const res = await api.get(`/customers/${customer.id}/kasbon`)
      setKasbonMap((prev) => ({ ...prev, [customer.id]: res.data }))
    } catch (e) {
      console.error(e)
    } finally {
      setKasbonLoading(false)
    }
  }

  function refreshKasbon(customerId: string) {
    setKasbonMap((prev) => {
      const next = { ...prev }
      delete next[customerId]
      return next
    })
    setExpandedId(customerId)
    api.get(`/customers/${customerId}/kasbon`).then((res) => {
      setKasbonMap((prev) => ({ ...prev, [customerId]: res.data }))
    }).catch(console.error)
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.patch(`/customers/${deleteTarget.id}`, { isActive: false })
      setDeleteTarget(null)
      fetchAll()
    } catch {
      alert('Gagal menonaktifkan pelanggan')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Pelanggan</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{customers.length} pelanggan terdaftar</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
        >
          + Tambah Pelanggan
        </button>
      </div>

      <input
        type="text"
        placeholder="Cari nama atau nomor HP..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full mb-4 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
      />

      {loading ? (
        <p className="text-sm text-zinc-500 py-8 text-center">Memuat...</p>
      ) : customers.length === 0 ? (
        <div className="text-center py-16 text-zinc-400">
          <p className="text-lg font-medium mb-1">Belum ada pelanggan</p>
          <p className="text-sm">Klik &quot;+ Tambah Pelanggan&quot; untuk mulai</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200">
                <th className="text-left px-4 py-3 font-medium text-zinc-600">Nama</th>
                <th className="text-left px-4 py-3 font-medium text-zinc-600">No. HP</th>
                <th className="text-left px-4 py-3 font-medium text-zinc-600">Tipe</th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">Poin</th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">Kasbon</th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => {
                const records = kasbonMap[c.id] ?? []
                const balance = kasbonBalance(records)
                const isExpanded = expandedId === c.id
                const highKasbon = balance > 500000

                return (
                  <>
                    <tr
                      key={c.id}
                      className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50 cursor-pointer"
                      onClick={() => handleExpand(c)}
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900">{c.name}</div>
                        {c.address && <div className="text-xs text-zinc-400 truncate max-w-[180px]">{c.address}</div>}
                      </td>
                      <td className="px-4 py-3 text-zinc-600">{c.phone ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${TYPE_BADGE[c.customerType]}`}>
                          {c.customerType}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right text-zinc-700 font-medium">{c.loyaltyPoints}</td>
                      <td className="px-4 py-3 text-right">
                        {isExpanded && records.length > 0 ? (
                          <span className={`font-semibold ${highKasbon ? 'text-red-600' : 'text-zinc-900'}`}>
                            {formatRupiah(balance)}
                            {highKasbon && (
                              <span className="ml-1.5 inline-block px-1.5 py-0.5 bg-red-100 text-red-600 text-xs rounded-full font-medium">!</span>
                            )}
                          </span>
                        ) : (
                          <span className="text-zinc-400 text-xs">klik untuk lihat</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => setEditCustomer(c)}
                            className="px-2.5 py-1 text-xs bg-zinc-100 text-zinc-700 rounded-md hover:bg-zinc-200 transition-colors font-medium"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => setDeleteTarget(c)}
                            className="px-2.5 py-1 text-xs bg-red-100 text-red-700 rounded-md hover:bg-red-200 transition-colors font-medium"
                          >
                            Nonaktifkan
                          </button>
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr key={`${c.id}-expand`} className="bg-zinc-50 border-b border-zinc-100">
                        <td colSpan={6} className="px-6 pb-4 pt-2">
                          {kasbonLoading && !kasbonMap[c.id] ? (
                            <p className="text-xs text-zinc-400">Memuat riwayat kasbon...</p>
                          ) : records.length === 0 ? (
                            <p className="text-xs text-zinc-400">Belum ada catatan kasbon.</p>
                          ) : (
                            <div>
                              <div className="flex items-center justify-between mb-3">
                                <div>
                                  <span className="text-xs text-zinc-500">Total kasbon: </span>
                                  <span className={`text-sm font-bold ${highKasbon ? 'text-red-600' : 'text-zinc-900'}`}>
                                    {formatRupiah(balance)}
                                  </span>
                                  {highKasbon && (
                                    <span className="ml-2 px-2 py-0.5 bg-red-100 text-red-600 text-xs rounded-full font-semibold">
                                      Melebihi Rp 500.000
                                    </span>
                                  )}
                                </div>
                                <button
                                  onClick={(e) => { e.stopPropagation(); setPaymentTarget(c) }}
                                  className="px-3 py-1.5 bg-zinc-900 text-white text-xs font-medium rounded-lg hover:bg-zinc-800 transition-colors"
                                >
                                  Catat Pembayaran
                                </button>
                              </div>

                              <table className="w-full text-xs border border-zinc-200 rounded-lg overflow-hidden">
                                <thead>
                                  <tr className="bg-zinc-100">
                                    <th className="text-left px-3 py-2 font-medium text-zinc-600">Tanggal</th>
                                    <th className="text-left px-3 py-2 font-medium text-zinc-600">Keterangan</th>
                                    <th className="text-right px-3 py-2 font-medium text-zinc-600">Jumlah</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {records.map((r) => (
                                    <tr key={r.id} className="border-t border-zinc-100">
                                      <td className="px-3 py-2 text-zinc-500">
                                        {new Date(r.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                                      </td>
                                      <td className="px-3 py-2 text-zinc-600">{r.notes ?? '—'}</td>
                                      <td className={`px-3 py-2 text-right font-semibold ${r.type === 'DEBIT' ? 'text-red-600' : 'text-green-600'}`}>
                                        {r.type === 'DEBIT' ? '+' : '-'}{formatRupiah(r.amount)}
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && (
        <CustomerFormModal
          onClose={() => setShowAdd(false)}
          onSaved={() => { setShowAdd(false); fetchAll() }}
        />
      )}

      {editCustomer && (
        <CustomerFormModal
          customer={editCustomer}
          onClose={() => setEditCustomer(null)}
          onSaved={() => { setEditCustomer(null); fetchAll() }}
        />
      )}

      {paymentTarget && (
        <PaymentModal
          customer={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSaved={() => {
            setPaymentTarget(null)
            refreshKasbon(paymentTarget.id)
          }}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="font-semibold text-zinc-900 mb-2">Nonaktifkan Pelanggan?</h2>
            <p className="text-sm text-zinc-600 mb-1">
              <span className="font-medium">{deleteTarget.name}</span> akan dinonaktifkan.
            </p>
            <p className="text-xs text-zinc-400 mb-6">
              Data transaksi dan kasbon tetap tersimpan (soft delete).
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2.5 border border-zinc-200 text-zinc-700 text-sm font-medium rounded-lg hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 py-2.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? 'Memproses...' : 'Ya, Nonaktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function CustomerFormModal({
  customer,
  onClose,
  onSaved,
}: {
  customer?: Customer
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!customer
  const [form, setForm] = useState({
    name: customer?.name ?? '',
    phone: customer?.phone ?? '',
    address: customer?.address ?? '',
    customerType: (customer?.customerType ?? 'RETAIL') as CustomerType,
    notes: customer?.notes ?? '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const payload = {
        name: form.name,
        phone: form.phone || null,
        address: form.address || null,
        customerType: form.customerType,
        notes: form.notes || null,
      }
      if (isEdit) {
        await api.patch(`/customers/${customer!.id}`, payload)
      } else {
        await api.post('/customers', payload)
      }
      onSaved()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setError(msg ?? 'Gagal menyimpan pelanggan')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={isEdit ? `Edit — ${customer!.name}` : 'Tambah Pelanggan Baru'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nama *">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={INPUT}
            placeholder="cth: Budi Santoso"
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="No. HP / WA">
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={INPUT}
              placeholder="08xxxxxxxxxx"
            />
          </Field>
          <Field label="Tipe Pelanggan">
            <select
              value={form.customerType}
              onChange={(e) => setForm({ ...form, customerType: e.target.value as CustomerType })}
              className={INPUT}
            >
              <option value="RETAIL">RETAIL</option>
              <option value="GROSIR">GROSIR</option>
              <option value="MEMBER">MEMBER</option>
            </select>
          </Field>
        </div>

        <Field label="Alamat">
          <input
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className={INPUT}
            placeholder="Jl. ..."
          />
        </Field>

        <Field label="Catatan">
          <textarea
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className={`${INPUT} resize-none`}
            rows={2}
            placeholder="opsional"
          />
        </Field>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Tambah Pelanggan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function PaymentModal({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({ amount: 0, notes: '' })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (form.amount <= 0) { setError('Jumlah harus lebih dari 0'); return }
    setLoading(true)
    try {
      await api.post(`/customers/${customer.id}/kasbon/payment`, {
        amount: form.amount,
        notes: form.notes || null,
      })
      onSaved()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setError(msg ?? 'Gagal mencatat pembayaran')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={`Catat Pembayaran — ${customer.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-zinc-50 rounded-lg px-4 py-3 text-sm text-zinc-600">
          Pembayaran ini akan mengurangi saldo kasbon pelanggan.
        </div>

        <Field label="Jumlah Pembayaran (Rp) *">
          <input
            required
            type="number"
            min={1}
            value={form.amount || ''}
            onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
            className={INPUT}
            placeholder="0"
            autoFocus
          />
        </Field>

        <Field label="Keterangan">
          <input
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className={INPUT}
            placeholder="cth: Bayar cicilan kasbon"
          />
        </Field>

        {form.amount > 0 && (
          <div className="bg-green-50 rounded-lg px-4 py-3 text-sm text-green-800">
            Pembayaran: <span className="font-bold">{formatRupiah(form.amount)}</span>
          </div>
        )}

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : 'Catat Pembayaran'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <h2 className="font-semibold text-zinc-900">{title}</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-700 text-xl leading-none">&times;</button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-medium text-zinc-600 mb-1">{label}</label>
      {children}
    </div>
  )
}

const INPUT = 'w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900'
const BTN_PRIMARY = 'flex-1 py-2.5 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors'
const BTN_SECONDARY = 'flex-1 py-2.5 border border-zinc-200 text-zinc-700 text-sm font-medium rounded-lg hover:bg-zinc-50 transition-colors'
