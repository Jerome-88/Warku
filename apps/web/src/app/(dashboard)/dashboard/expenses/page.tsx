'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Receipt, Plus, Trash2, X } from 'lucide-react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'

type ExpenseCategory = 'ELECTRICITY' | 'RENT' | 'SALARY' | 'PACKAGING' | 'TRANSPORT' | 'OTHER'

interface Expense {
  id: string
  category: ExpenseCategory
  description: string
  amount: string
  expenseDate: string
  receiptUrl: string | null
  createdAt: string
}

const CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  ELECTRICITY: 'Listrik',
  RENT: 'Sewa',
  SALARY: 'Gaji',
  PACKAGING: 'Packaging',
  TRANSPORT: 'Transport',
  OTHER: 'Lainnya',
}

const CATEGORY_COLOR: Record<ExpenseCategory, string> = {
  ELECTRICITY: 'bg-blue-50 text-blue-700',
  RENT: 'bg-purple-50 text-purple-700',
  SALARY: 'bg-orange-50 text-orange-700',
  PACKAGING: 'bg-green-50 text-green-700',
  TRANSPORT: 'bg-yellow-50 text-yellow-700',
  OTHER: 'bg-zinc-100 text-zinc-600',
}

function currentMonthRange() {
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().slice(0, 10)
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 0).toISOString().slice(0, 10)
  return { from, to }
}

const CATEGORIES: ExpenseCategory[] = ['ELECTRICITY', 'RENT', 'SALARY', 'PACKAGING', 'TRANSPORT', 'OTHER']

export default function ExpensesPage() {
  const queryClient = useQueryClient()
  const defaultRange = currentMonthRange()
  const [from, setFrom] = useState(defaultRange.from)
  const [to, setTo] = useState(defaultRange.to)
  const [showModal, setShowModal] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)

  const [form, setForm] = useState({
    category: 'OTHER' as ExpenseCategory,
    description: '',
    amount: '',
    expenseDate: new Date().toISOString().slice(0, 10),
    receiptUrl: '',
  })

  const { data, isLoading } = useQuery<Expense[]>({
    queryKey: ['expenses', from, to],
    queryFn: async () => (await api.get(`/expenses?from=${from}&to=${to}`)).data,
    staleTime: 30_000,
  })

  const expenses = data ?? []
  const totalAmount = expenses.reduce((sum, e) => sum + Number(e.amount), 0)

  const createMutation = useMutation({
    mutationFn: (body: typeof form) =>
      api.post('/expenses', {
        category: body.category,
        description: body.description,
        amount: Number(body.amount),
        expenseDate: body.expenseDate,
        receiptUrl: body.receiptUrl || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      setShowModal(false)
      setForm({ category: 'OTHER', description: '', amount: '', expenseDate: new Date().toISOString().slice(0, 10), receiptUrl: '' })
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/expenses/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
      setDeleteId(null)
    },
  })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Receipt className="w-5 h-5 text-zinc-600" />
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Pengeluaran</h1>
            <p className="text-sm text-zinc-500">Kelola biaya operasional toko</p>
          </div>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah
        </button>
      </div>

      <div className="flex flex-wrap gap-3 mb-6">
        <div className="flex items-center gap-2">
          <label className="text-sm text-zinc-500">Dari</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-zinc-500">Sampai</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
          />
        </div>
      </div>

      <div className="bg-white rounded-xl border border-zinc-200 p-5 mb-6">
        <p className="text-xs text-zinc-500 mb-1">Total Pengeluaran</p>
        <p className="text-2xl font-bold text-red-600">{formatRupiah(totalAmount)}</p>
        <p className="text-xs text-zinc-400 mt-1">{expenses.length} transaksi dalam periode ini</p>
      </div>

      {isLoading ? (
        <div className="text-center text-sm text-zinc-400 py-12">Memuat...</div>
      ) : (
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Tanggal</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Kategori</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Deskripsi</th>
                <th className="text-right px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Jumlah</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {expenses.map((expense) => (
                <tr key={expense.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3 text-zinc-500 whitespace-nowrap">
                    {new Date(expense.expenseDate).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${CATEGORY_COLOR[expense.category]}`}>
                      {CATEGORY_LABEL[expense.category]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">{expense.description}</td>
                  <td className="px-4 py-3 text-right font-semibold text-zinc-900">
                    {formatRupiah(Number(expense.amount))}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setDeleteId(expense.id)}
                      className="p-1.5 text-zinc-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {expenses.length === 0 && (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-sm text-zinc-400">
                    Belum ada pengeluaran dalam periode ini
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-base font-semibold text-zinc-900">Tambah Pengeluaran</h2>
              <button onClick={() => setShowModal(false)} className="text-zinc-400 hover:text-zinc-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Kategori</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value as ExpenseCategory })}
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Deskripsi</label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Misal: Tagihan listrik Juli"
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Jumlah (Rp)</label>
                <input
                  type="number"
                  min={0}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  placeholder="0"
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Tanggal</label>
                <input
                  type="date"
                  value={form.expenseDate}
                  onChange={(e) => setForm({ ...form, expenseDate: e.target.value })}
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">URL Struk (opsional)</label>
                <input
                  type="url"
                  value={form.receiptUrl}
                  onChange={(e) => setForm({ ...form, receiptUrl: e.target.value })}
                  placeholder="https://..."
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>
            </div>

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 px-4 py-2 text-sm border border-zinc-200 text-zinc-600 rounded-lg hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                onClick={() => createMutation.mutate(form)}
                disabled={!form.description || !form.amount || createMutation.isPending}
                className="flex-1 px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg disabled:opacity-40 hover:bg-zinc-800"
              >
                {createMutation.isPending ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm mx-4 p-6">
            <h2 className="text-base font-semibold text-zinc-900 mb-2">Hapus Pengeluaran?</h2>
            <p className="text-sm text-zinc-500 mb-6">Tindakan ini tidak dapat dibatalkan.</p>
            <div className="flex gap-2">
              <button
                onClick={() => setDeleteId(null)}
                className="flex-1 px-4 py-2 text-sm border border-zinc-200 text-zinc-600 rounded-lg hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteId)}
                disabled={deleteMutation.isPending}
                className="flex-1 px-4 py-2 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 disabled:opacity-40"
              >
                {deleteMutation.isPending ? 'Menghapus...' : 'Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
