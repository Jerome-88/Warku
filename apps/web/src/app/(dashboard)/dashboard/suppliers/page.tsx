'use client'

import { useState, useEffect, useCallback } from 'react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

interface Supplier {
  id: string
  name: string
  phone: string | null
  address: string | null
  paymentTerms: number
  notes: string | null
  createdAt: string
}

interface Product {
  id: string
  name: string
  unit: string
}

interface POItem {
  id: string
  productId: string
  product: { name: string; unit: string }
  expectedQty: number
  expectedPrice: number | string
  receivedQty: number
  actualPrice: number | string | null
}

interface PurchaseOrder {
  id: string
  poNumber: string
  supplierId: string
  supplier: { name: string }
  status: 'DRAFT' | 'ORDERED' | 'RECEIVED' | 'CANCELLED'
  expectedDelivery: string | null
  notes: string | null
  createdAt: string
  items: POItem[]
}

const STATUS_BADGE: Record<PurchaseOrder['status'], string> = {
  DRAFT: 'bg-zinc-100 text-zinc-600',
  ORDERED: 'bg-blue-100 text-blue-700',
  RECEIVED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-600',
}

const STATUS_LABEL: Record<PurchaseOrder['status'], string> = {
  DRAFT: 'Draft',
  ORDERED: 'Dikirim',
  RECEIVED: 'Diterima',
  CANCELLED: 'Dibatalkan',
}

const INPUT = 'w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900'
const BTN_PRIMARY = 'flex-1 py-2.5 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 disabled:opacity-50 transition-colors'
const BTN_SECONDARY = 'flex-1 py-2.5 border border-zinc-200 text-zinc-700 text-sm font-medium rounded-lg hover:bg-zinc-50 transition-colors'

function apiErrMsg(err: unknown): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Terjadi kesalahan'
}

export default function SuppliersPage() {
  const [tab, setTab] = useState<'suppliers' | 'purchase-orders'>('suppliers')
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [pos, setPOs] = useState<PurchaseOrder[]>([])
  const [loadingSuppliers, setLoadingSuppliers] = useState(true)
  const [loadingPOs, setLoadingPOs] = useState(true)

  const [showAddSupplier, setShowAddSupplier] = useState(false)
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null)
  const [showCreatePO, setShowCreatePO] = useState(false)
  const [detailPO, setDetailPO] = useState<PurchaseOrder | null>(null)
  const [receivePO, setReceivePO] = useState<PurchaseOrder | null>(null)

  const fetchSuppliers = useCallback(async () => {
    setLoadingSuppliers(true)
    try {
      const res = await api.get('/suppliers')
      setSuppliers(res.data)
    } catch {
    } finally {
      setLoadingSuppliers(false)
    }
  }, [])

  const fetchPOs = useCallback(async () => {
    setLoadingPOs(true)
    try {
      const res = await api.get('/suppliers/purchase-orders')
      setPOs(res.data)
    } catch {
    } finally {
      setLoadingPOs(false)
    }
  }, [])

  useEffect(() => { fetchSuppliers() }, [fetchSuppliers])
  useEffect(() => { fetchPOs() }, [fetchPOs])

  async function handleCancelPO(po: PurchaseOrder) {
    if (!confirm(`Batalkan PO ${po.poNumber}?`)) return
    try {
      await api.patch(`/suppliers/purchase-orders/${po.id}/status`, { status: 'CANCELLED' })
      fetchPOs()
    } catch (err) {
      alert(apiErrMsg(err))
    }
  }

  async function handleMarkOrdered(po: PurchaseOrder) {
    try {
      await api.patch(`/suppliers/purchase-orders/${po.id}/status`, { status: 'ORDERED' })
      fetchPOs()
    } catch (err) {
      alert(apiErrMsg(err))
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Supplier</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Kelola pemasok dan purchase order</p>
        </div>
        {tab === 'suppliers' && (
          <button
            onClick={() => setShowAddSupplier(true)}
            className="px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
          >
            + Tambah Supplier
          </button>
        )}
        {tab === 'purchase-orders' && (
          <button
            onClick={() => setShowCreatePO(true)}
            className="px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
          >
            + Buat PO
          </button>
        )}
      </div>

      <div className="flex gap-1 mb-6 border-b border-zinc-200">
        {(['suppliers', 'purchase-orders'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2.5 text-sm font-medium transition-colors -mb-px ${
              tab === t
                ? 'border-b-2 border-zinc-900 text-zinc-900'
                : 'text-zinc-500 hover:text-zinc-700'
            }`}
          >
            {t === 'suppliers' ? 'Supplier' : 'Purchase Order'}
          </button>
        ))}
      </div>

      {tab === 'suppliers' && (
        <>
          {loadingSuppliers ? (
            <p className="text-sm text-zinc-400 py-8 text-center">Memuat...</p>
          ) : suppliers.length === 0 ? (
            <div className="text-center py-16 text-zinc-400">
              <p className="text-lg font-medium mb-1">Belum ada supplier</p>
              <p className="text-sm">Klik &quot;+ Tambah Supplier&quot; untuk mulai</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200">
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Nama</th>
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Telepon</th>
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Alamat</th>
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Termin Bayar</th>
                    <th className="text-right px-4 py-3 font-medium text-zinc-600">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map((s) => (
                    <tr key={s.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <div className="font-medium text-zinc-900">{s.name}</div>
                        {s.notes && <div className="text-xs text-zinc-400 mt-0.5">{s.notes}</div>}
                      </td>
                      <td className="px-4 py-3 text-zinc-600">{s.phone ?? '—'}</td>
                      <td className="px-4 py-3 text-zinc-600 max-w-xs truncate">{s.address ?? '—'}</td>
                      <td className="px-4 py-3 text-zinc-600">
                        {s.paymentTerms > 0 ? `${s.paymentTerms} hari` : 'Tunai'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          onClick={() => setEditSupplier(s)}
                          className="px-2.5 py-1 text-xs bg-zinc-100 text-zinc-700 rounded-md hover:bg-zinc-200 transition-colors font-medium"
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === 'purchase-orders' && (
        <>
          {loadingPOs ? (
            <p className="text-sm text-zinc-400 py-8 text-center">Memuat...</p>
          ) : pos.length === 0 ? (
            <div className="text-center py-16 text-zinc-400">
              <p className="text-lg font-medium mb-1">Belum ada Purchase Order</p>
              <p className="text-sm">Klik &quot;+ Buat PO&quot; untuk mulai</p>
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200">
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">No. PO</th>
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Supplier</th>
                    <th className="text-center px-4 py-3 font-medium text-zinc-600">Status</th>
                    <th className="text-left px-4 py-3 font-medium text-zinc-600">Est. Kirim</th>
                    <th className="text-right px-4 py-3 font-medium text-zinc-600">Item</th>
                    <th className="text-right px-4 py-3 font-medium text-zinc-600">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {pos.map((po) => (
                    <tr key={po.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                      <td className="px-4 py-3">
                        <div className="font-mono font-medium text-zinc-900">{po.poNumber}</div>
                        <div className="text-xs text-zinc-400">
                          {new Date(po.createdAt).toLocaleDateString('id-ID')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-zinc-700">{po.supplier.name}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_BADGE[po.status]}`}>
                          {STATUS_LABEL[po.status]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-zinc-600">
                        {po.expectedDelivery
                          ? new Date(po.expectedDelivery).toLocaleDateString('id-ID')
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-zinc-700">{po.items.length} item</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setDetailPO(po)}
                            className="px-2.5 py-1 text-xs bg-zinc-100 text-zinc-700 rounded-md hover:bg-zinc-200 transition-colors font-medium"
                          >
                            Detail
                          </button>
                          {po.status === 'DRAFT' && (
                            <button
                              onClick={() => handleMarkOrdered(po)}
                              className="px-2.5 py-1 text-xs bg-blue-100 text-blue-700 rounded-md hover:bg-blue-200 transition-colors font-medium"
                            >
                              Kirim
                            </button>
                          )}
                          {po.status === 'ORDERED' && (
                            <button
                              onClick={() => setReceivePO(po)}
                              className="px-2.5 py-1 text-xs bg-green-100 text-green-700 rounded-md hover:bg-green-200 transition-colors font-medium"
                            >
                              Terima Barang
                            </button>
                          )}
                          {(po.status === 'DRAFT' || po.status === 'ORDERED') && (
                            <button
                              onClick={() => handleCancelPO(po)}
                              className="px-2.5 py-1 text-xs bg-red-100 text-red-600 rounded-md hover:bg-red-200 transition-colors font-medium"
                            >
                              Batalkan
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {showAddSupplier && (
        <SupplierModal
          onClose={() => setShowAddSupplier(false)}
          onSaved={() => { setShowAddSupplier(false); fetchSuppliers() }}
        />
      )}

      {editSupplier && (
        <SupplierModal
          supplier={editSupplier}
          onClose={() => setEditSupplier(null)}
          onSaved={() => { setEditSupplier(null); fetchSuppliers() }}
        />
      )}

      {showCreatePO && (
        <CreatePOModal
          suppliers={suppliers}
          onClose={() => setShowCreatePO(false)}
          onSaved={() => { setShowCreatePO(false); fetchPOs() }}
        />
      )}

      {detailPO && (
        <PODetailModal po={detailPO} onClose={() => setDetailPO(null)} />
      )}

      {receivePO && (
        <ReceiveGoodsModal
          po={receivePO}
          onClose={() => setReceivePO(null)}
          onSaved={() => { setReceivePO(null); fetchPOs() }}
        />
      )}
    </div>
  )
}

function SupplierModal({
  supplier,
  onClose,
  onSaved,
}: {
  supplier?: Supplier
  onClose: () => void
  onSaved: () => void
}) {
  const isEdit = !!supplier
  const [form, setForm] = useState({
    name: supplier?.name ?? '',
    phone: supplier?.phone ?? '',
    address: supplier?.address ?? '',
    paymentTerms: supplier?.paymentTerms ?? 0,
    notes: supplier?.notes ?? '',
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const body = {
        name: form.name,
        phone: form.phone || undefined,
        address: form.address || undefined,
        paymentTerms: form.paymentTerms,
        notes: form.notes || undefined,
      }
      if (isEdit) {
        await api.patch(`/suppliers/${supplier!.id}`, body)
      } else {
        await api.post('/suppliers', body)
      }
      onSaved()
    } catch (err) {
      setError(apiErrMsg(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={isEdit ? `Edit — ${supplier!.name}` : 'Tambah Supplier'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nama Supplier *">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={INPUT}
            placeholder="cth: PT Sumber Makmur"
            autoFocus
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Telepon">
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className={INPUT}
              placeholder="cth: 08123456789"
            />
          </Field>
          <Field label="Termin Bayar (hari)">
            <input
              type="number"
              min={0}
              value={form.paymentTerms}
              onChange={(e) => setForm({ ...form, paymentTerms: Number(e.target.value) })}
              className={INPUT}
              placeholder="0 = tunai"
            />
          </Field>
        </div>

        <Field label="Alamat">
          <textarea
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className={INPUT}
            rows={2}
            placeholder="Alamat lengkap supplier"
          />
        </Field>

        <Field label="Catatan">
          <input
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            className={INPUT}
            placeholder="opsional"
          />
        </Field>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Tambah Supplier'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

interface POFormItem {
  productId: string
  productName: string
  unit: string
  expectedQty: number
  expectedPrice: number
}

function CreatePOModal({
  suppliers,
  onClose,
  onSaved,
}: {
  suppliers: Supplier[]
  onClose: () => void
  onSaved: () => void
}) {
  const [supplierId, setSupplierId] = useState('')
  const [expectedDelivery, setExpectedDelivery] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<POFormItem[]>([])
  const [productSearch, setProductSearch] = useState('')
  const [searchResults, setSearchResults] = useState<Product[]>([])
  const [searching, setSearching] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function searchProducts(q: string) {
    if (!q.trim()) { setSearchResults([]); return }
    setSearching(true)
    try {
      const res = await api.get('/products', { params: { q, limit: 10 } })
      setSearchResults(res.data.items ?? [])
    } catch {
    } finally {
      setSearching(false)
    }
  }

  useEffect(() => {
    const t = setTimeout(() => searchProducts(productSearch), 300)
    return () => clearTimeout(t)
  }, [productSearch])

  function addProduct(p: Product) {
    if (items.find((i) => i.productId === p.id)) return
    setItems([...items, { productId: p.id, productName: p.name, unit: p.unit, expectedQty: 1, expectedPrice: 0 }])
    setProductSearch('')
    setSearchResults([])
  }

  function removeItem(idx: number) {
    setItems(items.filter((_, i) => i !== idx))
  }

  function updateItem(idx: number, field: keyof POFormItem, value: number) {
    setItems(items.map((item, i) => i === idx ? { ...item, [field]: value } : item))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (!supplierId) { setError('Pilih supplier terlebih dahulu'); return }
    if (items.length === 0) { setError('Tambahkan minimal 1 produk'); return }
    if (items.some((i) => i.expectedPrice <= 0)) { setError('Harga satuan semua item harus lebih dari 0'); return }
    setLoading(true)
    try {
      await api.post('/suppliers/purchase-orders', {
        supplierId,
        expectedDelivery: expectedDelivery || undefined,
        notes: notes || undefined,
        items: items.map((i) => ({
          productId: i.productId,
          expectedQty: i.expectedQty,
          expectedPrice: i.expectedPrice,
        })),
      })
      onSaved()
    } catch (err) {
      setError(apiErrMsg(err))
    } finally {
      setLoading(false)
    }
  }

  const totalValue = items.reduce((sum, i) => sum + i.expectedQty * i.expectedPrice, 0)

  return (
    <Modal title="Buat Purchase Order" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Supplier *">
            <select
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className={INPUT}
              required
            >
              <option value="">— Pilih supplier —</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Est. Tanggal Kirim">
            <input
              type="date"
              value={expectedDelivery}
              onChange={(e) => setExpectedDelivery(e.target.value)}
              className={INPUT}
            />
          </Field>
        </div>

        <Field label="Catatan">
          <input
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className={INPUT}
            placeholder="opsional"
          />
        </Field>

        <div>
          <label className="block text-xs font-medium text-zinc-600 mb-1">Cari Produk</label>
          <div className="relative">
            <input
              value={productSearch}
              onChange={(e) => setProductSearch(e.target.value)}
              className={INPUT}
              placeholder="Ketik nama produk..."
            />
            {searchResults.length > 0 && (
              <div className="absolute z-10 left-0 right-0 top-full mt-1 bg-white border border-zinc-200 rounded-lg shadow-lg max-h-48 overflow-y-auto">
                {searchResults.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProduct(p)}
                    className="w-full text-left px-3 py-2 text-sm hover:bg-zinc-50 flex items-center justify-between"
                  >
                    <span className="font-medium text-zinc-800">{p.name}</span>
                    <span className="text-xs text-zinc-400">{p.unit}</span>
                  </button>
                ))}
              </div>
            )}
            {searching && (
              <div className="absolute z-10 left-0 right-0 top-full mt-1 bg-white border border-zinc-200 rounded-lg shadow-lg px-3 py-2 text-sm text-zinc-400">
                Mencari...
              </div>
            )}
          </div>
        </div>

        {items.length > 0 && (
          <div className="border border-zinc-200 rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200">
                  <th className="text-left px-3 py-2 text-xs font-medium text-zinc-500">Produk</th>
                  <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Qty</th>
                  <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Harga Satuan</th>
                  <th className="px-3 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {items.map((item, idx) => (
                  <tr key={item.productId} className="border-b border-zinc-100 last:border-0">
                    <td className="px-3 py-2">
                      <div className="font-medium text-zinc-800">{item.productName}</div>
                      <div className="text-xs text-zinc-400">{item.unit}</div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={1}
                        value={item.expectedQty}
                        onChange={(e) => updateItem(idx, 'expectedQty', Number(e.target.value))}
                        className="w-20 border border-zinc-200 rounded px-2 py-1 text-sm text-right focus:outline-none focus:ring-1 focus:ring-zinc-900"
                      />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <input
                        type="number"
                        min={0}
                        value={item.expectedPrice || ''}
                        onChange={(e) => updateItem(idx, 'expectedPrice', Number(e.target.value))}
                        className="w-28 border border-zinc-200 rounded px-2 py-1 text-sm text-right focus:outline-none focus:ring-1 focus:ring-zinc-900"
                        placeholder="0"
                      />
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => removeItem(idx)}
                        className="text-red-400 hover:text-red-600 text-lg leading-none"
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalValue > 0 && (
              <div className="bg-zinc-50 px-3 py-2 text-sm text-right border-t border-zinc-200">
                <span className="text-zinc-500">Total estimasi: </span>
                <span className="font-bold text-zinc-900">{formatRupiah(totalValue)}</span>
              </div>
            )}
          </div>
        )}

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : 'Buat PO'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function PODetailModal({ po, onClose }: { po: PurchaseOrder; onClose: () => void }) {
  return (
    <Modal title={`Detail PO — ${po.poNumber}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Supplier</p>
            <p className="font-medium text-zinc-800">{po.supplier.name}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Status</p>
            <span className={`inline-flex items-center text-xs font-medium px-2.5 py-1 rounded-full ${STATUS_BADGE[po.status]}`}>
              {STATUS_LABEL[po.status]}
            </span>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Tanggal Buat</p>
            <p className="text-zinc-700">{new Date(po.createdAt).toLocaleDateString('id-ID')}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500 mb-0.5">Est. Kirim</p>
            <p className="text-zinc-700">
              {po.expectedDelivery ? new Date(po.expectedDelivery).toLocaleDateString('id-ID') : '—'}
            </p>
          </div>
        </div>

        {po.notes && (
          <div className="bg-zinc-50 rounded-lg px-3 py-2 text-sm text-zinc-600">
            {po.notes}
          </div>
        )}

        <div className="border border-zinc-200 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200">
                <th className="text-left px-3 py-2 text-xs font-medium text-zinc-500">Produk</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Qty Pesan</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Harga Est.</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Qty Terima</th>
                <th className="text-right px-3 py-2 text-xs font-medium text-zinc-500">Harga Aktual</th>
              </tr>
            </thead>
            <tbody>
              {po.items.map((item) => (
                <tr key={item.id} className="border-b border-zinc-100 last:border-0">
                  <td className="px-3 py-2">
                    <div className="font-medium text-zinc-800">{item.product.name}</div>
                    <div className="text-xs text-zinc-400">{item.product.unit}</div>
                  </td>
                  <td className="px-3 py-2 text-right text-zinc-700">{item.expectedQty}</td>
                  <td className="px-3 py-2 text-right text-zinc-700">{formatRupiah(Number(item.expectedPrice))}</td>
                  <td className="px-3 py-2 text-right">
                    {item.receivedQty > 0 ? (
                      <span className={item.receivedQty >= item.expectedQty ? 'text-green-600 font-medium' : 'text-yellow-600 font-medium'}>
                        {item.receivedQty}
                      </span>
                    ) : (
                      <span className="text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right text-zinc-700">
                    {item.actualPrice ? formatRupiah(Number(item.actualPrice)) : <span className="text-zinc-400">—</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button onClick={onClose} className="w-full py-2.5 border border-zinc-200 text-zinc-700 text-sm font-medium rounded-lg hover:bg-zinc-50 transition-colors">
          Tutup
        </button>
      </div>
    </Modal>
  )
}

interface ReceiveFormItem {
  poItemId: string
  productName: string
  unit: string
  expectedQty: number
  expectedPrice: number
  receivedQty: number
  actualPrice: number
  batchNumber: string
  expiryDate: string
}

function ReceiveGoodsModal({
  po,
  onClose,
  onSaved,
}: {
  po: PurchaseOrder
  onClose: () => void
  onSaved: () => void
}) {
  const [items, setItems] = useState<ReceiveFormItem[]>(
    po.items.map((i) => ({
      poItemId: i.id,
      productName: i.product.name,
      unit: i.product.unit,
      expectedQty: i.expectedQty,
      expectedPrice: Number(i.expectedPrice),
      receivedQty: i.expectedQty,
      actualPrice: Number(i.expectedPrice),
      batchNumber: '',
      expiryDate: '',
    }))
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  function updateItem(idx: number, field: keyof ReceiveFormItem, value: string | number) {
    setItems(items.map((item, i) => i === idx ? { ...item, [field]: value } : item))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    if (items.some((i) => i.receivedQty <= 0)) { setError('Qty terima harus lebih dari 0'); return }
    if (items.some((i) => i.actualPrice <= 0)) { setError('Harga aktual harus lebih dari 0'); return }
    setLoading(true)
    try {
      const res = await api.post(`/suppliers/purchase-orders/${po.id}/receive`, {
        items: items.map((i) => ({
          poItemId: i.poItemId,
          receivedQty: i.receivedQty,
          actualPrice: i.actualPrice,
          batchNumber: i.batchNumber || undefined,
          expiryDate: i.expiryDate || undefined,
        })),
      })
      if (res.data.priceAlerts?.length > 0) {
        const alerts = res.data.priceAlerts
          .map((a: { productName: string; expected: number; actual: number; pct: number }) =>
            `${a.productName}: ekspektasi ${formatRupiah(a.expected)}, aktual ${formatRupiah(a.actual)} (${a.pct.toFixed(1)}%)`
          )
          .join('\n')
        alert(`Perhatian — perbedaan harga >5%:\n${alerts}`)
      }
      onSaved()
    } catch (err) {
      setError(apiErrMsg(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={`Terima Barang — ${po.poNumber}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="text-sm text-zinc-500 bg-zinc-50 rounded-lg px-3 py-2">
          Supplier: <span className="font-medium text-zinc-800">{po.supplier.name}</span>
        </div>

        <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
          {items.map((item, idx) => (
            <div key={item.poItemId} className="border border-zinc-200 rounded-lg p-3 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-zinc-800 text-sm">{item.productName}</p>
                  <p className="text-xs text-zinc-400">Pesan: {item.expectedQty} {item.unit} @ {formatRupiah(item.expectedPrice)}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Qty Diterima *">
                  <input
                    type="number"
                    min={1}
                    value={item.receivedQty}
                    onChange={(e) => updateItem(idx, 'receivedQty', Number(e.target.value))}
                    className={INPUT}
                  />
                </Field>
                <Field label="Harga Aktual *">
                  <input
                    type="number"
                    min={1}
                    value={item.actualPrice || ''}
                    onChange={(e) => updateItem(idx, 'actualPrice', Number(e.target.value))}
                    className={INPUT}
                    placeholder="0"
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="No. Batch">
                  <input
                    value={item.batchNumber}
                    onChange={(e) => updateItem(idx, 'batchNumber', e.target.value)}
                    className={INPUT}
                    placeholder="opsional"
                  />
                </Field>
                <Field label="Tgl. Expired">
                  <input
                    type="date"
                    value={item.expiryDate}
                    onChange={(e) => updateItem(idx, 'expiryDate', e.target.value)}
                    className={INPUT}
                  />
                </Field>
              </div>

              {item.actualPrice > 0 && item.expectedPrice > 0 && Math.abs(item.actualPrice - item.expectedPrice) / item.expectedPrice > 0.05 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded px-2.5 py-1.5 text-xs text-yellow-800">
                  Harga berbeda {((Math.abs(item.actualPrice - item.expectedPrice) / item.expectedPrice) * 100).toFixed(1)}% dari estimasi
                </div>
              )}
            </div>
          ))}
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : 'Terima & Simpan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 sticky top-0 bg-white rounded-t-2xl z-10">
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
