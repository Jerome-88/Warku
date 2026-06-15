'use client'

import { useState, useEffect } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts'
import { TrendingUp, TrendingDown, Minus, Plus, X } from 'lucide-react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

interface DailyPoint { date: string; in: number; out: number }
interface CategoryPoint { label: string; type: string; amount: number }
interface CashflowData {
  totalIn: number
  totalOut: number
  net: number
  dailyData: DailyPoint[]
  categories: CategoryPoint[]
}

// ── Period helpers ────────────────────────────────────────────────────────────
function isoDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function getPeriodRange(period: 'today' | '7d' | 'month') {
  const now = new Date()
  if (period === 'today') {
    return { from: isoDate(now), to: isoDate(now) }
  }
  if (period === '7d') {
    const from = new Date(now)
    from.setDate(from.getDate() - 6)
    return { from: isoDate(from), to: isoDate(now) }
  }
  // month
  const from = new Date(now.getFullYear(), now.getMonth(), 1)
  return { from: isoDate(from), to: isoDate(now) }
}

const PERIOD_LABELS: Record<string, string> = {
  today: 'Hari Ini',
  '7d': '7 Hari',
  month: 'Bulan Ini',
}

// ── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({
  label, amount, type,
}: { label: string; amount: number; type: 'in' | 'out' | 'net' }) {
  const color =
    type === 'in'  ? 'text-emerald-600' :
    type === 'out' ? 'text-red-600'     :
    amount >= 0    ? 'text-blue-600'    : 'text-red-600'

  const bg =
    type === 'in'  ? 'bg-emerald-50 border-emerald-200' :
    type === 'out' ? 'bg-red-50 border-red-200'         :
    amount >= 0    ? 'bg-blue-50 border-blue-200'       : 'bg-red-50 border-red-200'

  const Icon =
    type === 'in'  ? TrendingUp   :
    type === 'out' ? TrendingDown :
    amount >= 0    ? TrendingUp   : TrendingDown

  return (
    <div className={`rounded-xl border p-4 ${bg}`}>
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-4 h-4 ${color}`} />
        <span className="text-xs font-medium text-zinc-500">{label}</span>
      </div>
      <p className={`text-2xl font-extrabold tabular-nums ${color}`}>
        {formatRupiah(Math.abs(amount))}
      </p>
    </div>
  )
}

// ── Manual Entry Modal ────────────────────────────────────────────────────────
function ManualModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({
    type: 'IN' as 'IN' | 'OUT',
    amount: '',
    notes: '',
    flowDate: new Date().toISOString().slice(0, 10),
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const amount = Number(form.amount)
    if (!amount || amount <= 0) { setError('Jumlah harus lebih dari 0'); return }
    if (!form.notes.trim()) { setError('Keterangan wajib diisi'); return }
    setLoading(true)
    setError('')
    try {
      await api.post('/cashflow', {
        type: form.type,
        amount,
        notes: form.notes.trim(),
        flowDate: form.flowDate,
      })
      onSaved()
    } catch {
      setError('Gagal menyimpan')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200">
          <h2 className="font-semibold text-zinc-900">Tambah Cashflow Manual</h2>
          <button onClick={onClose} className="text-zinc-400 hover:text-zinc-700">
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-4">
          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">Jenis</label>
            <div className="flex gap-2">
              {(['IN', 'OUT'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, type: t })}
                  className={`flex-1 py-2 text-sm font-semibold rounded-lg border transition-colors ${
                    form.type === t
                      ? t === 'IN'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-zinc-600 border-zinc-200 hover:bg-zinc-50'
                  }`}
                >
                  {t === 'IN' ? '↑ Masuk' : '↓ Keluar'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">Jumlah (Rp)</label>
            <input
              type="number"
              min={1}
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
              className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
              placeholder="0"
              autoFocus
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">Keterangan</label>
            <input
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
              placeholder="cth: Modal awal, Penarikan, dsb."
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-600 mb-1">Tanggal</label>
            <input
              type="date"
              value={form.flowDate}
              onChange={(e) => setForm({ ...form, flowDate: e.target.value })}
              className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
            />
          </div>

          {error && <p className="text-sm text-red-500">{error}</p>}

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 border border-zinc-200 text-zinc-700 text-sm font-medium rounded-lg hover:bg-zinc-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 disabled:opacity-50"
            >
              {loading ? 'Menyimpan...' : 'Simpan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Custom chart tooltip ──────────────────────────────────────────────────────
function CustomTooltip({ active, payload, label }: {
  active?: boolean
  payload?: Array<{ name: string; value: number; color: string }>
  label?: string
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white border border-zinc-200 rounded-xl shadow-lg px-3 py-2 text-xs">
      <p className="font-semibold text-zinc-700 mb-1">{label}</p>
      {payload.map((p) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: {formatRupiah(p.value)}
        </p>
      ))}
    </div>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function CashflowPage() {
  const [period, setPeriod] = useState<'today' | '7d' | 'month'>('7d')
  const [data, setData] = useState<CashflowData | null>(null)
  const [loading, setLoading] = useState(true)
  const [showManual, setShowManual] = useState(false)

  async function fetchData() {
    setLoading(true)
    try {
      const { from, to } = getPeriodRange(period)
      const res = await api.get('/analytics/cashflow', { params: { from, to } })
      setData(res.data)
    } catch { /* ignore */ }
    finally { setLoading(false) }
  }

  useEffect(() => { fetchData() }, [period])

  const maxCat = data
    ? Math.max(...data.categories.map((c) => c.amount), 1)
    : 1

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-zinc-900">Cashflow</h1>
          <p className="text-sm text-zinc-500 mt-0.5">Arus kas masuk dan keluar</p>
        </div>
        <button
          onClick={() => setShowManual(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah Manual
        </button>
      </div>

      {/* Period pills */}
      <div className="flex gap-2 mb-6">
        {(['today', '7d', 'month'] as const).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(p)}
            className={`px-4 py-1.5 text-sm font-medium rounded-full border transition-colors ${
              period === p
                ? 'bg-zinc-900 text-white border-zinc-900'
                : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-400'
            }`}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[0,1,2].map((i) => <div key={i} className="h-24 rounded-xl bg-zinc-100 animate-pulse" />)}
        </div>
      ) : data ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-3 gap-4 mb-6">
            <KpiCard label="Kas Masuk" amount={data.totalIn} type="in" />
            <KpiCard label="Kas Keluar" amount={data.totalOut} type="out" />
            <KpiCard label="Net Cashflow" amount={data.net} type="net" />
          </div>

          {/* Bar Chart */}
          {data.dailyData.length > 0 && (
            <div className="bg-white rounded-xl border border-zinc-200 p-5 mb-6">
              <h2 className="text-sm font-semibold text-zinc-700 mb-4">Arus Kas Harian</h2>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.dailyData} barCategoryGap="30%">
                  <CartesianGrid strokeDasharray="3 3" stroke="#f4f4f5" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 10, fill: '#71717a' }}
                    tickFormatter={(v: string) => v.slice(5)} // MM-DD
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#71717a' }}
                    tickFormatter={(v: number) => `${(v / 1000).toFixed(0)}k`}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="in" name="Masuk" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="out" name="Keluar" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Category Breakdown */}
          {data.categories.length > 0 && (
            <div className="bg-white rounded-xl border border-zinc-200 p-5">
              <h2 className="text-sm font-semibold text-zinc-700 mb-4">Breakdown Kategori</h2>
              <div className="space-y-3">
                {data.categories
                  .sort((a, b) => b.amount - a.amount)
                  .map((cat) => {
                    const pct = (cat.amount / maxCat) * 100
                    const isIn = cat.type === 'IN'
                    return (
                      <div key={cat.label}>
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-2">
                            <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              isIn ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                            }`}>
                              {isIn ? '↑' : '↓'}
                            </span>
                            <span className="text-sm text-zinc-700">{cat.label}</span>
                          </div>
                          <span className={`text-sm font-semibold tabular-nums ${
                            isIn ? 'text-emerald-700' : 'text-red-600'
                          }`}>
                            {formatRupiah(cat.amount)}
                          </span>
                        </div>
                        <div className="h-1.5 bg-zinc-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isIn ? 'bg-emerald-400' : 'bg-red-400'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    )
                  })}
              </div>
            </div>
          )}

          {data.categories.length === 0 && data.dailyData.length === 0 && (
            <div className="text-center py-20 text-zinc-400">
              <Minus className="w-10 h-10 mx-auto mb-3 text-zinc-300" />
              <p className="font-medium">Belum ada data cashflow</p>
              <p className="text-sm mt-1">Lakukan transaksi atau tambah entri manual</p>
            </div>
          )}
        </>
      ) : null}

      {showManual && (
        <ManualModal
          onClose={() => setShowManual(false)}
          onSaved={() => { setShowManual(false); fetchData() }}
        />
      )}
    </div>
  )
}
