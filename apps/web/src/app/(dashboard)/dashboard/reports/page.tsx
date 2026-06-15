'use client'

import { useState } from 'react'
import { FileSpreadsheet, FileText, Download, Calendar, AlertCircle } from 'lucide-react'

function toDate(d: Date) {
  return d.toISOString().slice(0, 10)
}

function last(n: number) {
  return toDate(new Date(Date.now() - n * 86_400_000))
}

const PRESETS = [
  { label: 'Hari ini',  from: () => toDate(new Date()), to: () => toDate(new Date()) },
  { label: '7 hari',   from: () => last(6),            to: () => toDate(new Date()) },
  { label: '30 hari',  from: () => last(29),           to: () => toDate(new Date()) },
  { label: 'Bulan ini', from: () => toDate(new Date(new Date().getFullYear(), new Date().getMonth(), 1)), to: () => toDate(new Date()) },
]

export default function ReportsPage() {
  const [from, setFrom] = useState(last(29))
  const [to, setTo] = useState(toDate(new Date()))
  const [loading, setLoading] = useState<'excel' | 'pdf' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const apiUrl = process.env['NEXT_PUBLIC_API_URL'] ?? 'http://localhost:3001'

  async function download(format: 'excel' | 'pdf') {
    setError(null)
    setLoading(format)
    try {
      const ext = format === 'excel' ? 'xlsx' : 'pdf'
      const url = `${apiUrl}/api/v1/reports/sales.${ext}?from=${from}&to=${to}`
      const token = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token ?? ''}` },
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`)
      }
      const blob = await res.blob()
      const objUrl = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = objUrl
      a.download = `laporan-penjualan-${from}-${to}.${ext}`
      a.click()
      URL.revokeObjectURL(objUrl)
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Gagal mengunduh laporan')
    } finally {
      setLoading(null)
    }
  }

  function applyPreset(p: (typeof PRESETS)[number]) {
    setFrom(p.from())
    setTo(p.to())
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-[18px] font-extrabold text-slate-900">Unduh Laporan</h1>
        <p className="text-[12px] text-slate-400 mt-0.5">
          Export data penjualan ke Excel atau PDF
        </p>
      </div>

      <div className="max-w-lg space-y-5">
        {/* ── Date range picker ─────────────────────────── */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-slate-500" />
            <h2 className="text-[13px] font-bold text-slate-900">Periode Laporan</h2>
          </div>

          {/* Presets */}
          <div className="flex flex-wrap gap-2 mb-4">
            {PRESETS.map((p) => (
              <button
                key={p.label}
                onClick={() => applyPreset(p)}
                className="px-3 py-1 text-[12px] font-medium border border-slate-200 rounded-lg hover:border-slate-400 hover:bg-slate-50 transition-colors"
              >
                {p.label}
              </button>
            ))}
          </div>

          {/* Custom range */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Dari</label>
              <input
                type="date"
                value={from}
                max={to}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-[13px] focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Sampai</label>
              <input
                type="date"
                value={to}
                min={from}
                onChange={(e) => setTo(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 text-[13px] focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-400 mt-3">
            Periode: <span className="font-semibold text-slate-600">{from}</span>
            {' '}hingga{' '}
            <span className="font-semibold text-slate-600">{to}</span>
          </p>
        </div>

        {/* ── Error ─────────────────────────────────────── */}
        {error && (
          <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <p className="text-[12px] text-red-700 font-medium">{error}</p>
          </div>
        )}

        {/* ── Download buttons ──────────────────────────── */}
        <div className="grid grid-cols-2 gap-3">
          {/* Excel */}
          <button
            onClick={() => download('excel')}
            disabled={loading !== null}
            className="flex flex-col items-center gap-2 p-5 bg-white border border-slate-200 rounded-2xl hover:border-emerald-400 hover:bg-emerald-50 transition-all group disabled:opacity-50"
          >
            <div className="w-10 h-10 bg-emerald-50 group-hover:bg-emerald-100 rounded-xl flex items-center justify-center transition-colors">
              {loading === 'excel' ? (
                <div className="w-4 h-4 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              )}
            </div>
            <div className="text-center">
              <p className="text-[13px] font-bold text-slate-900">Excel (.xlsx)</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Data lengkap per baris
              </p>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-700 font-semibold">
              <Download className="w-3 h-3" />
              Unduh
            </div>
          </button>

          {/* PDF */}
          <button
            onClick={() => download('pdf')}
            disabled={loading !== null}
            className="flex flex-col items-center gap-2 p-5 bg-white border border-slate-200 rounded-2xl hover:border-red-400 hover:bg-red-50 transition-all group disabled:opacity-50"
          >
            <div className="w-10 h-10 bg-red-50 group-hover:bg-red-100 rounded-xl flex items-center justify-center transition-colors">
              {loading === 'pdf' ? (
                <div className="w-4 h-4 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
              ) : (
                <FileText className="w-5 h-5 text-red-600" />
              )}
            </div>
            <div className="text-center">
              <p className="text-[13px] font-bold text-slate-900">PDF (.pdf)</p>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Ringkasan siap cetak
              </p>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-red-700 font-semibold">
              <Download className="w-3 h-3" />
              Unduh
            </div>
          </button>
        </div>

        {/* ── Info ──────────────────────────────────────── */}
        <div className="bg-slate-50 rounded-xl px-4 py-3 text-[11px] text-slate-500">
          <p className="font-semibold text-slate-700 mb-1">Isi laporan mencakup:</p>
          <ul className="space-y-0.5 list-disc list-inside">
            <li>Semua transaksi selesai dalam periode</li>
            <li>Detail item: produk, qty, harga jual, HPP, diskon</li>
            <li>Laba per item dan total</li>
            <li>Kasir yang melayani</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
