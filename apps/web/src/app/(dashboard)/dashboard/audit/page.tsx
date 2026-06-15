'use client'

import { useQuery } from '@tanstack/react-query'
import { Shield } from 'lucide-react'
import { api } from '@/lib/api'

interface ActivityLog {
  id: string
  actionType: string
  resourceType: string
  resourceId: string | null
  ipAddress: string | null
  createdAt: string
  user: { name: string; role: string }
}

const ACTION_COLOR: Record<string, string> = {
  LOGIN: 'bg-blue-50 text-blue-700',
  LOGOUT: 'bg-zinc-50 text-zinc-600',
  CREATE: 'bg-green-50 text-green-700',
  UPDATE: 'bg-yellow-50 text-yellow-700',
  DELETE: 'bg-red-50 text-red-700',
  VOID: 'bg-orange-50 text-orange-700',
}

export default function AuditPage() {
  const { data, isLoading } = useQuery<ActivityLog[]>({
    queryKey: ['audit-logs'],
    queryFn: async () => {
      const res = await api.get('/audit?limit=200')
      return res.data
    },
    staleTime: 30_000,
  })

  const logs = data ?? []

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <Shield className="w-5 h-5 text-zinc-600" />
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Audit Trail</h1>
          <p className="text-sm text-zinc-500">Riwayat semua aktivitas sistem</p>
        </div>
      </div>

      {isLoading ? (
        <div className="text-center text-sm text-zinc-400 py-12">Memuat...</div>
      ) : (
        <div className="bg-white rounded-2xl border border-zinc-200 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-zinc-50 border-b border-zinc-200">
              <tr>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Waktu</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">User</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Aksi</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">Resource</th>
                <th className="text-left px-4 py-3 text-xs font-medium text-zinc-500 uppercase">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-zinc-50">
                  <td className="px-4 py-2.5 text-zinc-500 text-xs whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString('id-ID')}
                  </td>
                  <td className="px-4 py-2.5">
                    <p className="font-medium text-zinc-800">{log.user.name}</p>
                    <p className="text-xs text-zinc-400">{log.user.role}</p>
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${ACTION_COLOR[log.actionType] ?? 'bg-zinc-100 text-zinc-600'}`}>
                      {log.actionType}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-600">
                    <span>{log.resourceType}</span>
                    {log.resourceId && <span className="text-zinc-400 ml-1 text-xs">{log.resourceId.slice(0, 8)}</span>}
                  </td>
                  <td className="px-4 py-2.5 text-zinc-400 text-xs">{log.ipAddress ?? '—'}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr><td colSpan={5} className="text-center py-8 text-sm text-zinc-400">Belum ada log</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
