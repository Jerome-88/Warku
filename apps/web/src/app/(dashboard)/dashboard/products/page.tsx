'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

interface Category { id: string; name: string }
interface Product {
  id: string
  name: string
  description: string | null
  barcode: string | null
  unit: string
  minStock: number
  isActive: boolean
  category: Category | null
  prices: Array<{ id: string; tier: string; price: number }>
  currentStock?: number
}

const UNITS = ['pcs', 'kg', 'liter', 'pak', 'karton', 'gram', 'ml']

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [showAdd, setShowAdd] = useState(false)
  const [editProduct, setEditProduct] = useState<Product | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Inline price editing
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null)
  const [priceInput, setPriceInput] = useState('')
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null)
  const priceInputRef = useRef<HTMLInputElement>(null)

  // Inline stock editing
  const [editingStockId, setEditingStockId] = useState<string | null>(null)
  const [stockQty, setStockQty] = useState('')
  const [stockBuyPrice, setStockBuyPrice] = useState('')
  const [savingStockId, setSavingStockId] = useState<string | null>(null)
  const stockQtyRef = useRef<HTMLInputElement>(null)

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/products/${deleteTarget.id}`)
      setDeleteTarget(null)
      fetchAll()
    } catch {
      alert('Gagal menghapus produk')
    } finally {
      setDeleting(false)
    }
  }

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [pRes, cRes] = await Promise.all([
        api.get('/products', { params: { limit: 500, q: search || undefined } }),
        api.get('/products/categories'),
      ])
      const prods: Product[] = pRes.data.items ?? []
      setProducts(prods)
      setCategories(cRes.data)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [search])

  useEffect(() => { fetchAll() }, [fetchAll])

  const retailPrice = (p: Product) =>
    p.prices.find((x) => x.tier === 'RETAIL')?.price ?? 0

  function startEditPrice(p: Product) {
    setEditingStockId(null)
    setEditingPriceId(p.id)
    setPriceInput(String(retailPrice(p) || ''))
    setTimeout(() => priceInputRef.current?.select(), 0)
  }

  async function savePrice(p: Product) {
    const price = Number(priceInput)
    if (!price || price <= 0) {
      setEditingPriceId(null)
      return
    }
    setSavingPriceId(p.id)
    try {
      await api.post(`/products/${p.id}/prices`, { tier: 'RETAIL', minQty: 1, price })
      setEditingPriceId(null)
      fetchAll()
    } catch {
      alert('Gagal menyimpan harga')
    } finally {
      setSavingPriceId(null)
    }
  }

  function startEditStock(p: Product) {
    setEditingPriceId(null)
    setEditingStockId(p.id)
    setStockQty('')
    setStockBuyPrice('')
    setTimeout(() => stockQtyRef.current?.focus(), 0)
  }

  async function saveStock(p: Product) {
    const qty = Number(stockQty)
    const buyPrice = Number(stockBuyPrice)
    if (qty <= 0 || buyPrice <= 0) return
    setSavingStockId(p.id)
    try {
      await api.post('/inventory/batches', {
        productId: p.id,
        quantity: qty,
        purchasePrice: buyPrice,
      })
      setEditingStockId(null)
      setStockQty('')
      setStockBuyPrice('')
      fetchAll()
    } catch {
      alert('Gagal menambah stok')
    } finally {
      setSavingStockId(null)
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Produk</h1>
          <p className="text-sm text-zinc-500 mt-0.5">{products.length} produk terdaftar</p>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
        >
          + Tambah Produk
        </button>
      </div>

      {/* Search */}
      <input
        type="text"
        placeholder="Cari nama atau barcode..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="w-full mb-4 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
      />

      {/* Hint */}
      <p className="text-xs text-zinc-400 mb-3">
        Klik nilai <span className="font-medium text-zinc-500">Harga Jual</span> untuk edit langsung •
        Klik <span className="font-medium text-green-600">+</span> di kolom Stok untuk tambah stok
      </p>

      {/* Table */}
      {loading ? (
        <p className="text-sm text-zinc-500 py-8 text-center">Memuat...</p>
      ) : products.length === 0 ? (
        <div className="text-center py-16 text-zinc-400">
          <p className="text-lg font-medium mb-1">Belum ada produk</p>
          <p className="text-sm">Klik &quot;+ Tambah Produk&quot; untuk mulai</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-zinc-50 border-b border-zinc-200">
                <th className="text-left px-4 py-3 font-medium text-zinc-600">Nama</th>
                <th className="text-left px-4 py-3 font-medium text-zinc-600">Kategori</th>
                <th className="text-left px-4 py-3 font-medium text-zinc-600">Satuan</th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">
                  Harga Jual
                  <span className="ml-1 text-[10px] font-normal text-zinc-400">(klik edit)</span>
                </th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">Stok</th>
                <th className="text-right px-4 py-3 font-medium text-zinc-600">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => {
                const stock = Number(p.currentStock ?? 0)
                const low = stock > 0 && stock <= Number(p.minStock)
                const empty = stock === 0

                return (
                  <tr key={p.id} className="border-b border-zinc-100 last:border-0 hover:bg-zinc-50">
                    {/* Nama */}
                    <td className="px-4 py-3">
                      <div className="font-medium text-zinc-900">{p.name}</div>
                      {p.barcode && <div className="text-xs text-zinc-400 font-mono">{p.barcode}</div>}
                    </td>

                    {/* Kategori */}
                    <td className="px-4 py-3 text-zinc-600">{p.category?.name ?? '—'}</td>

                    {/* Satuan */}
                    <td className="px-4 py-3 text-zinc-600">{p.unit}</td>

                    {/* Harga Jual — inline editable */}
                    <td className="px-4 py-3 text-right">
                      {editingPriceId === p.id ? (
                        <div className="flex items-center justify-end gap-1">
                          <input
                            ref={priceInputRef}
                            type="number"
                            min={1}
                            value={priceInput}
                            onChange={(e) => setPriceInput(e.target.value)}
                            onBlur={() => savePrice(p)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') { e.preventDefault(); savePrice(p) }
                              if (e.key === 'Escape') setEditingPriceId(null)
                            }}
                            className="w-36 text-right border border-zinc-400 rounded-md px-2 py-1 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-zinc-900"
                            placeholder="Harga retail"
                          />
                        </div>
                      ) : savingPriceId === p.id ? (
                        <span className="text-zinc-400 text-xs">Menyimpan…</span>
                      ) : (
                        <button
                          onClick={() => startEditPrice(p)}
                          title="Klik untuk edit harga retail"
                          className="group text-right w-full font-medium text-zinc-900 hover:text-zinc-600 cursor-text"
                        >
                          {retailPrice(p) > 0
                            ? formatRupiah(retailPrice(p))
                            : <span className="text-zinc-300 group-hover:text-zinc-500 text-xs">— klik set harga</span>}
                        </button>
                      )}
                    </td>

                    {/* Stok — inline add */}
                    <td className="px-4 py-3 text-right">
                      {editingStockId === p.id ? (
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          <input
                            ref={stockQtyRef}
                            type="number"
                            min={1}
                            placeholder="Qty"
                            value={stockQty}
                            onChange={(e) => setStockQty(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingStockId(null)
                            }}
                            className="w-16 text-center border border-zinc-400 rounded-md px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900"
                          />
                          <input
                            type="number"
                            min={1}
                            placeholder="Harga beli"
                            value={stockBuyPrice}
                            onChange={(e) => setStockBuyPrice(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveStock(p)
                              if (e.key === 'Escape') setEditingStockId(null)
                            }}
                            className="w-24 text-center border border-zinc-400 rounded-md px-1.5 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-zinc-900"
                          />
                          <button
                            onClick={() => saveStock(p)}
                            disabled={!stockQty || !stockBuyPrice || savingStockId === p.id}
                            className="w-6 h-6 flex items-center justify-center rounded-md bg-green-100 text-green-700 hover:bg-green-200 disabled:opacity-40 font-bold text-sm transition-colors"
                            title="Simpan (Enter)"
                          >
                            {savingStockId === p.id ? '…' : '✓'}
                          </button>
                          <button
                            onClick={() => setEditingStockId(null)}
                            className="w-6 h-6 flex items-center justify-center rounded-md bg-zinc-100 text-zinc-500 hover:bg-zinc-200 text-sm transition-colors"
                            title="Batal (Esc)"
                          >
                            ✕
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-2">
                          <span className={`inline-flex items-center gap-1 font-semibold ${
                            empty ? 'text-red-600' : low ? 'text-yellow-600' : 'text-green-600'
                          }`}>
                            <span className={`w-2 h-2 rounded-full shrink-0 ${
                              empty ? 'bg-red-500' : low ? 'bg-yellow-500' : 'bg-green-500'
                            }`} />
                            {stock} {p.unit}
                          </span>
                          <button
                            onClick={() => startEditStock(p)}
                            title="Tambah stok masuk"
                            className="w-5 h-5 flex items-center justify-center rounded bg-green-100 text-green-700 hover:bg-green-200 font-bold text-xs transition-colors shrink-0"
                          >
                            +
                          </button>
                        </div>
                      )}
                    </td>

                    {/* Aksi */}
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          onClick={() => setEditProduct(p)}
                          className="px-2.5 py-1 text-xs bg-zinc-100 text-zinc-700 rounded-md hover:bg-zinc-200 transition-colors font-medium"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => setDeleteTarget(p)}
                          className="px-2.5 py-1 text-xs bg-red-100 text-red-700 rounded-md hover:bg-red-200 transition-colors font-medium"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {showAdd && (
        <AddProductModal
          categories={categories}
          onClose={() => setShowAdd(false)}
          onSaved={() => { setShowAdd(false); fetchAll() }}
        />
      )}

      {editProduct && (
        <EditProductModal
          product={editProduct}
          categories={categories}
          onClose={() => setEditProduct(null)}
          onSaved={() => { setEditProduct(null); fetchAll() }}
        />
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm p-6">
            <h2 className="font-semibold text-zinc-900 mb-2">Hapus Produk?</h2>
            <p className="text-sm text-zinc-600 mb-1">
              <span className="font-medium">{deleteTarget.name}</span> akan dinonaktifkan.
            </p>
            <p className="text-xs text-zinc-400 mb-6">
              Data historis, stok, dan transaksi tetap tersimpan (soft delete).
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
                {deleting ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Add Product Modal ────────────────────────────────────────────────────────

function AddProductModal({
  categories,
  onClose,
  onSaved,
}: {
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    name: '', description: '', barcode: '', categoryId: '', unit: 'pcs',
    minStock: 0, retailPrice: 0, grosirPrice: 0, memberPrice: 0,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const product = await api.post('/products', {
        name: form.name,
        description: form.description || null,
        barcode: form.barcode || null,
        categoryId: form.categoryId || null,
        unit: form.unit,
        minStock: form.minStock,
      })
      const pricePromises = [
        form.retailPrice > 0 && api.post(`/products/${product.data.id}/prices`, { tier: 'RETAIL', minQty: 1, price: form.retailPrice }),
        form.grosirPrice > 0 && api.post(`/products/${product.data.id}/prices`, { tier: 'GROSIR', minQty: 1, price: form.grosirPrice }),
        form.memberPrice > 0 && api.post(`/products/${product.data.id}/prices`, { tier: 'MEMBER', minQty: 1, price: form.memberPrice }),
      ].filter(Boolean)
      await Promise.all(pricePromises)
      onSaved()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setError(msg ?? 'Gagal menyimpan produk')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title="Tambah Produk Baru" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nama Produk *">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={INPUT}
            placeholder="cth: Beras Premium 5kg"
            autoFocus
          />
        </Field>

        <Field label="Deskripsi">
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={INPUT}
            placeholder="Opsional"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Barcode">
            <input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              className={INPUT}
              placeholder="Scan atau ketik"
            />
          </Field>
          <Field label="Satuan *">
            <select
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className={INPUT}
            >
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Kategori">
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className={INPUT}
            >
              <option value="">— Pilih kategori —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Min. Stok Alert">
            <input
              type="number"
              min={0}
              value={form.minStock}
              onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
              className={INPUT}
            />
          </Field>
        </div>

        <p className="text-xs font-medium text-zinc-500 -mb-2">Harga Jual per Tier</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Retail">
            <input type="number" min={0} value={form.retailPrice || ''} onChange={(e) => setForm({ ...form, retailPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
          <Field label="Grosir">
            <input type="number" min={0} value={form.grosirPrice || ''} onChange={(e) => setForm({ ...form, grosirPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
          <Field label="Member">
            <input type="number" min={0} value={form.memberPrice || ''} onChange={(e) => setForm({ ...form, memberPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : 'Simpan Produk'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ─── Edit Product Modal ───────────────────────────────────────────────────────

function EditProductModal({
  product,
  categories,
  onClose,
  onSaved,
}: {
  product: Product
  categories: Category[]
  onClose: () => void
  onSaved: () => void
}) {
  const priceByTier = (tier: string) => product.prices.find((x) => x.tier === tier)?.price ?? 0
  const [form, setForm] = useState({
    name: product.name,
    description: product.description ?? '',
    barcode: product.barcode ?? '',
    categoryId: product.category?.id ?? '',
    unit: product.unit,
    minStock: product.minStock,
    retailPrice: priceByTier('RETAIL'),
    grosirPrice: priceByTier('GROSIR'),
    memberPrice: priceByTier('MEMBER'),
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await api.patch(`/products/${product.id}`, {
        name: form.name,
        description: form.description || null,
        barcode: form.barcode || null,
        categoryId: form.categoryId || null,
        unit: form.unit,
        minStock: form.minStock,
      })
      const tiers = [
        { tier: 'RETAIL', price: form.retailPrice },
        { tier: 'GROSIR', price: form.grosirPrice },
        { tier: 'MEMBER', price: form.memberPrice },
      ]
      await Promise.all(
        tiers
          .filter((t) => t.price > 0)
          .map((t) => api.post(`/products/${product.id}/prices`, { tier: t.tier, minQty: 1, price: t.price }))
      )
      onSaved()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setError(msg ?? 'Gagal menyimpan')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal title={`Edit — ${product.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Field label="Nama Produk *">
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={INPUT}
            autoFocus
          />
        </Field>

        <Field label="Deskripsi">
          <input
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={INPUT}
            placeholder="Opsional"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Barcode">
            <input
              value={form.barcode}
              onChange={(e) => setForm({ ...form, barcode: e.target.value })}
              className={INPUT}
            />
          </Field>
          <Field label="Satuan *">
            <select
              value={form.unit}
              onChange={(e) => setForm({ ...form, unit: e.target.value })}
              className={INPUT}
            >
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Kategori">
            <select
              value={form.categoryId}
              onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
              className={INPUT}
            >
              <option value="">— Pilih kategori —</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Min. Stok Alert">
            <input
              type="number"
              min={0}
              value={form.minStock}
              onChange={(e) => setForm({ ...form, minStock: Number(e.target.value) })}
              className={INPUT}
            />
          </Field>
        </div>

        <p className="text-xs font-medium text-zinc-500 -mb-2">Harga Jual per Tier</p>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Retail">
            <input type="number" min={0} value={form.retailPrice || ''} onChange={(e) => setForm({ ...form, retailPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
          <Field label="Grosir">
            <input type="number" min={0} value={form.grosirPrice || ''} onChange={(e) => setForm({ ...form, grosirPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
          <Field label="Member">
            <input type="number" min={0} value={form.memberPrice || ''} onChange={(e) => setForm({ ...form, memberPrice: Number(e.target.value) })} className={INPUT} placeholder="0" />
          </Field>
        </div>

        {error && <p className="text-sm text-red-500">{error}</p>}

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className={BTN_SECONDARY}>Batal</button>
          <button type="submit" disabled={loading} className={BTN_PRIMARY}>
            {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

// ─── Shared UI helpers ────────────────────────────────────────────────────────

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
