'use client'

import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { MessageCircle, CheckCircle, XCircle, Clock } from 'lucide-react'
import { api } from '@/lib/api'
import { formatRupiah } from '@/lib/utils'
import { useShiftStore } from '@/stores/shift.store'
import { getSocket } from '@/lib/socket'

interface WAOrder {
  id: string
  customerPhone: string
  status: 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'
  itemsSnapshot: Array<{ name: string; qty: number; unitPrice: number; subtotal: number }>
  total: string
  notes: string | null
  rejectedReason: string | null
  createdAt: string
}

export default function WAOrdersPage() {
  const queryClient = useQueryClient()
  const { shift } = useShiftStore()
  const [rejecting, setRejecting] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')

  const { data, isLoading } = useQuery<WAOrder[]>({
    queryKey: ['wa-orders'],
    queryFn: async () => {
      const res = await api.get('/wa-orders?status=PENDING_APPROVAL')
      return res.data
    },
    staleTime: 30_000,
  })

  // Socket.io: listen for new WA orders
  useEffect(() => {
    const socket = getSocket('OWNER')
    socket.on('wa_order:new', () => {
      queryClient.invalidateQueries({ queryKey: ['wa-orders'] })
    })
    socket.on('wa_order:approved', () => {
      queryClient.invalidateQueries({ queryKey: ['wa-orders'] })
    })
    return () => {
      socket.off('wa_order:new')
      socket.off('wa_order:approved')
    }
  }, [queryClient])

  const approveMutation = useMutation({
    mutationFn: (orderId: string) =>
      api.post(`/wa-orders/${orderId}/approve`, { shiftId: shift?.id }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wa-orders'] }),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason: string }) =>
      api.post(`/wa-orders/${orderId}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-orders'] })
      setRejecting(null)
      setRejectReason('')
    },
  })

  const orders = data ?? []

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <MessageCircle className="w-6 h-6 text-green-600" />
        <div>
          <h1 className="text-xl font-bold text-zinc-900">Pesanan WhatsApp</h1>
          <p className="text-sm text-zinc-500">Pesanan masuk dari bot WA — menunggu approval</p>
        </div>
        {orders.length > 0 && (
          <span className="ml-auto bg-red-500 text-white text-xs font-bold px-2.5 py-1 rounded-full">
            {orders.length}
          </span>
        )}
      </div>

      {!shift && (
        <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-4 text-sm text-yellow-800">
          Buka shift terlebih dahulu sebelum approve pesanan.
        </div>
      )}

      {isLoading ? (
        <div className="text-sm text-zinc-400 p-8 text-center">Memuat...</div>
      ) : orders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-zinc-200 p-12 text-center">
          <Clock className="w-10 h-10 text-zinc-300 mx-auto mb-3" />
          <p className="text-sm text-zinc-400">Belum ada pesanan WA yang menunggu</p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div key={order.id} className="bg-white rounded-2xl border border-zinc-200 p-5">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <p className="font-semibold text-zinc-900">+{order.customerPhone}</p>
                  <p className="text-xs text-zinc-400">
                    {new Date(order.createdAt).toLocaleString('id-ID')}
                  </p>
                </div>
                <span className="text-sm font-bold text-zinc-900">{formatRupiah(Number(order.total))}</span>
              </div>

              <ul className="text-sm space-y-1 mb-4 border-t border-zinc-100 pt-3">
                {order.itemsSnapshot.map((item, i) => (
                  <li key={i} className="flex justify-between text-zinc-600">
                    <span>{item.name} × {item.qty}</span>
                    <span>{formatRupiah(item.subtotal)}</span>
                  </li>
                ))}
              </ul>

              {rejecting === order.id ? (
                <div className="flex gap-2 mt-3">
                  <input
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="Alasan penolakan..."
                    className="flex-1 text-sm border rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-zinc-900"
                  />
                  <button
                    onClick={() => rejectMutation.mutate({ orderId: order.id, reason: rejectReason })}
                    disabled={!rejectReason || rejectMutation.isPending}
                    className="px-3 py-2 bg-red-600 text-white text-sm rounded-lg disabled:opacity-40"
                  >
                    Kirim
                  </button>
                  <button
                    onClick={() => setRejecting(null)}
                    className="px-3 py-2 bg-zinc-100 text-zinc-600 text-sm rounded-lg"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <button
                    onClick={() => approveMutation.mutate(order.id)}
                    disabled={!shift || approveMutation.isPending}
                    className="flex-1 flex items-center justify-center gap-2 py-2 bg-green-600 text-white text-sm font-medium rounded-xl disabled:opacity-40 hover:bg-green-700"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Approve
                  </button>
                  <button
                    onClick={() => setRejecting(order.id)}
                    className="flex-1 flex items-center justify-center gap-2 py-2 bg-red-50 text-red-600 text-sm font-medium rounded-xl hover:bg-red-100 border border-red-200"
                  >
                    <XCircle className="w-4 h-4" />
                    Tolak
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
