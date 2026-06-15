'use client'

import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { MessageCircle, Check, X, Clock, AlertCircle } from 'lucide-react'
import { api } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { useShiftStore } from '@/stores/shift.store'
import { formatRupiah } from '@/lib/utils'

interface WAOrderItem {
  product_id: string
  name: string
  qty: number
  unit_price: number
}

interface WAOrder {
  id: string
  customerPhone: string
  total: string
  notes: string | null
  itemsSnapshot: WAOrderItem[]
  createdAt: string
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (diff < 60) return `${diff}d`
  if (diff < 3600) return `${Math.floor(diff / 60)}m`
  if (diff < 86400) return `${Math.floor(diff / 3600)}j`
  return `${Math.floor(diff / 86400)}h`
}

interface RejectModalProps {
  orderId: string
  onClose: () => void
  onReject: (reason: string) => Promise<unknown>
}

function RejectModal({ orderId: _orderId, onClose, onReject }: RejectModalProps) {
  const [reason, setReason] = useState('')
  const [loading, setLoading] = useState(false)

  async function handle() {
    if (!reason.trim()) return
    setLoading(true)
    try { await onReject(reason) } finally { setLoading(false) }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="bg-white rounded-2xl w-full max-w-sm p-5">
        <h3 className="text-sm font-bold text-slate-900 mb-3">Alasan Penolakan</h3>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Stok habis / tidak tersedia..."
          rows={3}
          autoFocus
          className="w-full border border-slate-200 rounded-xl px-3 py-2 text-sm resize-none focus:outline-none focus:border-slate-900 mb-3"
        />
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2 border border-slate-200 text-slate-600 text-sm font-medium rounded-xl hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            onClick={handle}
            disabled={!reason.trim() || loading}
            className="flex-1 py-2 bg-red-600 text-white text-sm font-medium rounded-xl hover:bg-red-700 disabled:opacity-50"
          >
            {loading ? 'Menolak...' : 'Tolak Pesanan'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function WaOrdersWidget() {
  const queryClient = useQueryClient()
  const shift = useShiftStore((s) => s.shift)
  const [newBadge, setNewBadge] = useState(0)
  const [rejectTarget, setRejectTarget] = useState<string | null>(null)

  const { data: orders = [], isLoading } = useQuery<WAOrder[]>({
    queryKey: ['wa-orders-pending'],
    queryFn: async () => {
      const res = await api.get('/wa-orders?status=PENDING_APPROVAL')
      return res.data.items ?? res.data
    },
    staleTime: 30_000,
  })

  // Real-time: new WA orders via socket
  useEffect(() => {
    const socket = getSocket('OWNER')
    const handler = () => {
      setNewBadge((n) => n + 1)
      queryClient.invalidateQueries({ queryKey: ['wa-orders-pending'] })
    }
    socket.on('wa_order:new', handler)
    return () => { socket.off('wa_order:new', handler) }
  }, [queryClient])

  // Approve mutation
  const approveMutation = useMutation({
    mutationFn: (orderId: string) => {
      if (!shift?.id) throw new Error('NO_SHIFT')
      return api.post(`/wa-orders/${orderId}/approve`, { shiftId: shift.id })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['wa-orders-pending'] }),
  })

  // Reject mutation
  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/wa-orders/${id}/reject`, { reason }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['wa-orders-pending'] })
      setRejectTarget(null)
    },
  })

  function handleRead() {
    setNewBadge(0)
  }

  return (
    <>
      <div className="bg-white rounded-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <MessageCircle className="w-4 h-4 text-green-600" />
            <h3 className="text-[13px] font-bold text-slate-900">Pesanan WhatsApp</h3>
            {(newBadge > 0 || orders.length > 0) && (
              <span className="ml-1 min-w-[18px] h-[18px] bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center px-1 leading-none">
                {newBadge > 0 ? newBadge : orders.length}
              </span>
            )}
          </div>
          {newBadge > 0 && (
            <button
              onClick={handleRead}
              className="text-[11px] text-slate-400 hover:text-slate-700"
            >
              Tandai dibaca
            </button>
          )}
        </div>

        {/* No shift warning */}
        {!shift && (
          <div className="mx-4 mt-3 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl p-3">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-[11px] text-amber-700 font-medium">
              Butuh shift aktif kasir untuk menyetujui pesanan
            </p>
          </div>
        )}

        {/* List */}
        <div className="flex-1 overflow-y-auto max-h-72">
          {isLoading ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse flex gap-3">
                  <div className="w-8 h-8 rounded-full bg-slate-100 shrink-0" />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-3 bg-slate-100 rounded w-1/2" />
                    <div className="h-3 bg-slate-100 rounded w-full" />
                  </div>
                </div>
              ))}
            </div>
          ) : orders.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-slate-400 gap-2">
              <MessageCircle className="w-8 h-8 text-slate-200" />
              <p className="text-[12px] font-medium">Tidak ada pesanan menunggu</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {orders.map((order) => {
                const items = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : []
                const itemCount = items.reduce((s, i) => s + i.qty, 0)
                const isApproving = approveMutation.isPending && approveMutation.variables === order.id

                return (
                  <div key={order.id} className="px-4 py-3 hover:bg-slate-50 transition-colors">
                    {/* Top row */}
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 bg-green-100 rounded-full flex items-center justify-center shrink-0">
                          <MessageCircle className="w-3.5 h-3.5 text-green-600" />
                        </div>
                        <div>
                          <p className="text-[12px] font-semibold text-slate-800">
                            {order.customerPhone}
                          </p>
                          <p className="text-[10px] text-slate-400 flex items-center gap-1">
                            <Clock className="w-2.5 h-2.5" />
                            {timeAgo(order.createdAt)} lalu · {itemCount} item
                          </p>
                        </div>
                      </div>
                      <p className="text-[13px] font-bold text-slate-900 tabular-nums shrink-0">
                        {formatRupiah(Number(order.total))}
                      </p>
                    </div>

                    {/* Items preview */}
                    {items.length > 0 && (
                      <p className="text-[10px] text-slate-400 mb-2 ml-9 truncate">
                        {items.map((i) => `${i.name} x${i.qty}`).join(' · ')}
                      </p>
                    )}

                    {/* Notes */}
                    {order.notes && (
                      <p className="text-[10px] text-slate-400 italic mb-2 ml-9 truncate">
                        &ldquo;{order.notes}&rdquo;
                      </p>
                    )}

                    {/* Action buttons */}
                    <div className="flex gap-1.5 ml-9">
                      <button
                        onClick={() => approveMutation.mutate(order.id)}
                        disabled={!shift || isApproving}
                        className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-bold rounded-lg hover:bg-emerald-700 disabled:opacity-40 transition-colors"
                      >
                        <Check className="w-3 h-3" />
                        {isApproving ? 'Proses...' : 'Setujui'}
                      </button>
                      <button
                        onClick={() => setRejectTarget(order.id)}
                        disabled={rejectMutation.isPending}
                        className="flex items-center gap-1 px-2.5 py-1 bg-red-50 text-red-600 border border-red-200 text-[11px] font-bold rounded-lg hover:bg-red-100 transition-colors"
                      >
                        <X className="w-3 h-3" />
                        Tolak
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      {/* Reject modal */}
      {rejectTarget && (
        <RejectModal
          orderId={rejectTarget}
          onClose={() => setRejectTarget(null)}
          onReject={(reason) => rejectMutation.mutateAsync({ id: rejectTarget, reason })}
        />
      )}
    </>
  )
}
