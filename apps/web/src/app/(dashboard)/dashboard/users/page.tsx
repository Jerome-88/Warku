'use client'

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Users, Plus, X, Info } from 'lucide-react'
import { api } from '@/lib/api'

interface User {
  id: string
  name: string
  email: string
  role: 'OWNER' | 'KASIR'
  createdAt: string
}

export default function UsersPage() {
  const queryClient = useQueryClient()
  const [showModal, setShowModal] = useState(false)
  const [apiError, setApiError] = useState<string | null>(null)

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
  })

  const { data, isLoading, isError } = useQuery<User[]>({
    queryKey: ['users'],
    queryFn: async () => (await api.get('/auth/users')).data,
    staleTime: 60_000,
    retry: false,
  })

  const users = data ?? []

  const createMutation = useMutation({
    mutationFn: (body: { name: string; email: string; password: string; role: 'KASIR' }) =>
      api.post('/auth/register', body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['users'] })
      setShowModal(false)
      setForm({ name: '', email: '', password: '' })
      setApiError(null)
    },
    onError: (err: any) => {
      setApiError(err?.response?.data?.error ?? 'Gagal menambahkan user')
    },
  })

  function handleSubmit() {
    setApiError(null)
    if (!form.name || !form.email || !form.password) {
      setApiError('Semua field wajib diisi')
      return
    }
    createMutation.mutate({ ...form, role: 'KASIR' })
  }

  const ROLE_COLOR: Record<string, string> = {
    OWNER: 'bg-purple-50 text-purple-700',
    KASIR: 'bg-blue-50 text-blue-700',
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Users className="w-5 h-5 text-zinc-600" />
          <div>
            <h1 className="text-xl font-bold text-zinc-900">Manajemen User</h1>
            <p className="text-sm text-zinc-500">Akun kasir yang dapat mengakses sistem</p>
          </div>
        </div>
        <button
          onClick={() => { setShowModal(true); setApiError(null) }}
          className="flex items-center gap-2 px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg hover:bg-zinc-800 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Tambah Kasir
        </button>
      </div>

      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 mb-6 flex gap-3">
        <Info className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
        <p className="text-sm text-blue-800">
          Akun <strong>OWNER</strong> hanya dapat dibuat langsung di database. Dari halaman ini hanya dapat menambah akun <strong>KASIR</strong>.
        </p>
      </div>

      {isLoading ? (
        <div className="text-center text-sm text-zinc-400 py-12">Memuat...</div>
      ) : isError ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-8 text-center">
          <p className="text-sm text-zinc-400 mb-1">Endpoint belum tersedia</p>
          <p className="text-xs text-zinc-300">GET /auth/users perlu ditambahkan ke backend</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Nama</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Email</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Role</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Bergabung</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-3 font-medium text-zinc-900">{user.name}</td>
                  <td className="px-4 py-3 text-zinc-600">{user.email}</td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${ROLE_COLOR[user.role] ?? 'bg-zinc-100 text-zinc-600'}`}>
                      {user.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-500 text-xs">
                    {new Date(user.createdAt).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </td>
                </tr>
              ))}
              {users.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center py-10 text-sm text-zinc-400">
                    Belum ada user terdaftar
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
              <h2 className="text-base font-semibold text-zinc-900">Tambah Akun Kasir</h2>
              <button
                onClick={() => { setShowModal(false); setApiError(null) }}
                className="text-zinc-400 hover:text-zinc-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Nama kasir"
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="kasir@toko.com"
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Password</label>
                <input
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="Min. 8 karakter"
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-900"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Role</label>
                <input
                  type="text"
                  value="KASIR"
                  disabled
                  className="w-full border border-zinc-200 rounded-lg px-3 py-2 text-sm bg-zinc-50 text-zinc-400 cursor-not-allowed"
                />
              </div>
            </div>

            {apiError && (
              <p className="mt-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {apiError}
              </p>
            )}

            <div className="flex gap-2 mt-6">
              <button
                onClick={() => { setShowModal(false); setApiError(null) }}
                className="flex-1 px-4 py-2 text-sm border border-zinc-200 text-zinc-600 rounded-lg hover:bg-zinc-50"
              >
                Batal
              </button>
              <button
                onClick={handleSubmit}
                disabled={createMutation.isPending}
                className="flex-1 px-4 py-2 bg-zinc-900 text-white text-sm font-medium rounded-lg disabled:opacity-40 hover:bg-zinc-800"
              >
                {createMutation.isPending ? 'Menyimpan...' : 'Buat Akun'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
