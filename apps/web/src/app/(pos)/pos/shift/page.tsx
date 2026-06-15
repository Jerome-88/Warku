'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useShiftStore } from '@/stores/shift.store'
import { useAuthStore } from '@/stores/auth.store'
import { formatRupiah } from '@/lib/utils'
import { api } from '@/lib/api'

export default function ShiftPage() {
  const { shift, isOpen, fetch, open, close } = useShiftStore()
  const user = useAuthStore((s) => s.user)
  const router = useRouter()
  const [amount, setAmount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [report, setReport] = useState<Record<string, unknown> | null>(null)

  useEffect(() => { fetch() }, [fetch])

  async function handleOpen() {
    setError('')
    setLoading(true)
    try {
      await open(amount)
      router.replace('/pos')
    } catch {
      setError('Gagal membuka shift')
    } finally {
      setLoading(false)
    }
  }

  async function handleClose() {
    if (!shift) return
    setError('')
    setLoading(true)
    try {
      const rep = await api.get(`/shifts/${shift.id}/report`)
      setReport(rep.data.summary)
      await close(shift.id, amount)
    } catch {
      setError('Gagal menutup shift')
    } finally {
      setLoading(false)
    }
  }

  const summary = report as {
    totalRevenue?: number
    transactionCount?: number
    grossProfit?: number
    discrepancy?: number
    byMethod?: Record<string, number>
  } | null

  if (summary) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-sm p-8 max-w-md w-full">
          <h1 className="text-2xl font-bold mb-1">Shift Ditutup</h1>
          <p className="text-sm text-zinc-500 mb-6">Ringkasan shift hari ini</p>

          <div className="space-y-3">
            <Row label="Total Transaksi" value={String(summary.transactionCount ?? 0)} />
            <Row label="Total Penjualan" value={formatRupiah(summary.totalRevenue ?? 0)} />
            <Row label="Laba Kotor" value={formatRupiah(summary.grossProfit ?? 0)} highlight />
            {summary.byMethod && Object.entries(summary.byMethod).map(([m, v]) => (
              <Row key={m} label={m} value={formatRupiah(v)} />
            ))}
            {summary.discrepancy !== undefined && summary.discrepancy !== null && (
              <Row
                label="Selisih Kas"
                value={formatRupiah(summary.discrepancy)}
                highlight={summary.discrepancy !== 0}
              />
            )}
          </div>

          <button
            onClick={() => router.replace('/pos')}
            className="mt-6 w-full py-3 bg-zinc-900 text-white rounded-xl font-semibold"
          >
            Buka Shift Baru
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl shadow-sm p-8 max-w-md w-full">
        <h1 className="text-2xl font-bold mb-1">
          {isOpen ? 'Tutup Shift' : 'Buka Shift'}
        </h1>
        <p className="text-sm text-zinc-500 mb-6">
          {isOpen
            ? `Shift aktif: ${shift?.kasir?.name ?? user?.name}`
            : `Kasir: ${user?.name}`}
        </p>

        <div className="mb-6">
          <label className="block text-sm font-medium text-zinc-700 mb-2">
            {isOpen ? 'Jumlah uang di laci (hitung fisik)' : 'Uang awal di laci'}
          </label>
          <input
            type="number"
            min={0}
            value={amount || ''}
            onChange={(e) => setAmount(Number(e.target.value))}
            className="w-full text-right text-2xl font-bold border-2 rounded-xl px-4 py-3 focus:outline-none focus:ring-2 focus:ring-zinc-900"
            placeholder="0"
            autoFocus
          />
          {amount > 0 && (
            <p className="text-sm text-zinc-500 mt-1 text-right">{formatRupiah(amount)}</p>
          )}
        </div>

        {error && <p className="text-sm text-red-500 mb-4">{error}</p>}

        <button
          onClick={isOpen ? handleClose : handleOpen}
          disabled={loading}
          className={`w-full py-4 rounded-xl font-bold text-lg disabled:opacity-40 ${
            isOpen
              ? 'bg-red-600 text-white hover:bg-red-700'
              : 'bg-zinc-900 text-white hover:bg-zinc-800'
          }`}
        >
          {loading
            ? 'Memproses...'
            : isOpen
            ? 'Tutup Shift'
            : 'Buka Shift'}
        </button>
      </div>
    </div>
  )
}

function Row({
  label,
  value,
  highlight,
}: {
  label: string
  value: string
  highlight?: boolean
}) {
  return (
    <div className="flex justify-between items-center py-2 border-b border-zinc-100">
      <span className="text-sm text-zinc-600">{label}</span>
      <span className={`text-sm font-semibold ${highlight ? 'text-zinc-900 text-base' : 'text-zinc-700'}`}>
        {value}
      </span>
    </div>
  )
}
