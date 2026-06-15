'use client'

import { useEffect, useRef, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  MessageCircle, CheckCircle, XCircle, Clock, AlertCircle,
  Wifi, WifiOff, ChevronDown, Send, X,
} from 'lucide-react'
import { api } from '@/lib/api'
import { getSocket } from '@/lib/socket'
import { useShiftStore } from '@/stores/shift.store'
import { formatRupiah } from '@/lib/utils'

// ── Types ─────────────────────────────────────────────────────────────────────

type WAOrderStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED'

interface OrderItem {
  name: string
  qty: number
  unitPrice: number
  subtotal: number
}

interface WAOrder {
  id: string
  customerPhone: string
  status: WAOrderStatus
  itemsSnapshot: OrderItem[]
  total: string
  notes: string | null
  rejectedReason: string | null
  createdAt: string
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s}d lalu`
  if (s < 3600) return `${Math.floor(s / 60)}m lalu`
  if (s < 86400) return `${Math.floor(s / 3600)}j lalu`
  return `${Math.floor(s / 86400)}h lalu`
}

function fmtPhone(phone: string) {
  return phone.startsWith('62') ? '+' + phone : phone
}

// ── Status config ─────────────────────────────────────────────────────────────

const STATUS_CFG = {
  PENDING_APPROVAL: {
    border: 'border-l-amber-500',
    bg:     'bg-amber-50/40',
    badge:  'bg-amber-50 text-amber-700 border-amber-200',
    label:  'Menunggu',
    icon:   Clock,
  },
  APPROVED: {
    border: 'border-l-emerald-500',
    bg:     'bg-emerald-50/20',
    badge:  'bg-emerald-50 text-emerald-700 border-emerald-200',
    label:  'Disetujui',
    icon:   CheckCircle,
  },
  REJECTED: {
    border: 'border-l-slate-300',
    bg:     '',
    badge:  'bg-slate-50 text-slate-500 border-slate-200',
    label:  'Ditolak',
    icon:   XCircle,
  },
} as const

// ── Reject inline form ────────────────────────────────────────────────────────

function RejectForm({
  onSubmit,
  onCancel,
  loading,
}: {
  onSubmit: (reason: string) => void
  onCancel: () => void
  loading: boolean
}) {
  const [reason, setReason] = useState('')
  const inputRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { inputRef.current?.focus() }, [])

  return (
    <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
      <label className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
        Alasan penolakan
      </label>
      <textarea
        ref={inputRef}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Stok habis / tidak tersedia..."
        rows={2}
        className="w-full text-[12px] border border-slate-200 rounded-xl px-3 py-2 resize-none focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
      />
      <div className="flex gap-2">
        <button
          onClick={() => reason.trim() && onSubmit(reason.trim())}
          disabled={!reason.trim() || loading}
          className="flex items-center gap-1.5 px-3 py-1.5 bg-red-600 text-white text-[12px] font-bold rounded-xl hover:bg-red-700 disabled:opacity-40 transition-colors"
        >
          <Send className="w-3 h-3" />
          {loading ? 'Menolak...' : 'Tolak Pesanan'}
        </button>
        <button
          onClick={onCancel}
          className="px-3 py-1.5 border border-slate-200 text-slate-600 text-[12px] font-medium rounded-xl hover:bg-slate-50 transition-colors"
        >
          Batal
        </button>
      </div>
    </div>
  )
}

// ── Order card ────────────────────────────────────────────────────────────────

function OrderCard({
  order,
  onApprove,
  onReject,
  isNew,
}: {
  order: WAOrder
  onApprove: () => void
  onReject: (reason: string) => void
  isNew: boolean
}) {
  const { shift } = useShiftStore()
  const [showReject, setShowReject] = useState(false)
  const [approving, setApproving] = useState(false)
  const [rejecting, setRejecting] = useState(false)
  const cfg = STATUS_CFG[order.status]
  const StatusIcon = cfg.icon
  const items: OrderItem[] = Array.isArray(order.itemsSnapshot) ? order.itemsSnapshot : []
  const total = Number(order.total)

  async function handleApprove() {
    setApproving(true)
    try { await onApprove() } finally { setApproving(false) }
  }

  async function handleReject(reason: string) {
    setRejecting(true)
    try { await onReject(reason); setShowReject(false) } finally { setRejecting(false) }
  }

  return (
    <div
      className={[
        'border-l-4 border border-slate-200 rounded-xl px-4 py-4 transition-all',
        cfg.border, cfg.bg,
        isNew ? 'ring-2 ring-amber-400 ring-offset-1' : '',
      ].join(' ')}
    >
      {/* ── Row 1: phone + time + status + total ── */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-[14px] font-extrabold text-slate-900 tracking-tight">
              {fmtPhone(order.customerPhone)}
            </p>
            {isNew && (
              <span className="text-[9px] font-black bg-red-500 text-white px-1.5 py-0.5 rounded-full animate-pulse leading-none">
                BARU
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <Clock className="w-2.5 h-2.5 text-slate-400" />
            <span className="text-[10px] text-slate-400">{timeAgo(order.createdAt)}</span>
            <span className="text-[10px] text-slate-300">·</span>
            <span className="text-[10px] text-slate-400">
              {new Date(order.createdAt).toLocaleDateString('id-ID', {
                day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
              })}
            </span>
          </div>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[15px] font-extrabold text-slate-900 tabular-nums">
            {formatRupiah(total)}
          </p>
          <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border mt-0.5 ${cfg.badge}`}>
            <StatusIcon className="w-2.5 h-2.5" />
            {cfg.label}
          </span>
        </div>
      </div>

      {/* ── Row 2: items bullet list ── */}
      <div className="mb-3 space-y-1">
        {items.map((item, i) => (
          <div key={i} className="flex items-start gap-2">
            <span className="mt-1.5 w-1 h-1 rounded-full bg-slate-400 shrink-0" />
            <div className="flex items-baseline justify-between w-full min-w-0 gap-2">
              <span className="text-[12px] text-slate-700 font-medium truncate">
                {item.name}
                <span className="text-slate-400 font-normal ml-1">× {item.qty}</span>
              </span>
              <span className="text-[12px] text-slate-600 tabular-nums shrink-0">
                {formatRupiah(item.subtotal ?? item.unitPrice * item.qty)}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* ── Notes ── */}
      {order.notes && (
        <div className="mb-3 px-3 py-2 bg-white border border-slate-100 rounded-lg">
          <p className="text-[11px] text-slate-500 italic">&ldquo;{order.notes}&rdquo;</p>
        </div>
      )}

      {/* ── Rejection reason (if rejected) ── */}
      {order.status === 'REJECTED' && order.rejectedReason && (
        <div className="mb-3 px-3 py-2 bg-red-50 border border-red-100 rounded-lg">
          <p className="text-[10px] font-bold text-red-600 mb-0.5">Alasan ditolak:</p>
          <p className="text-[11px] text-red-700">{order.rejectedReason}</p>
        </div>
      )}

      {/* ── Action buttons (pending only) ── */}
      {order.status === 'PENDING_APPROVAL' && !showReject && (
        <div className="flex gap-2 mt-1">
          <button
            onClick={handleApprove}
            disabled={!shift || approving}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-emerald-600 text-white text-[12px] font-bold rounded-xl hover:bg-emerald-700 disabled:opacity-40 transition-colors"
          >
            <CheckCircle className="w-3.5 h-3.5" />
            {approving ? 'Memproses...' : 'Setujui'}
          </button>
          <button
            onClick={() => setShowReject(true)}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 bg-red-50 text-red-600 border border-red-200 text-[12px] font-bold rounded-xl hover:bg-red-100 transition-colors"
          >
            <XCircle className="w-3.5 h-3.5" />
            Tolak
          </button>
        </div>
      )}

      {/* No shift warning */}
      {order.status === 'PENDING_APPROVAL' && !shift && !showReject && (
        <p className="text-[10px] text-amber-600 font-medium mt-1.5 flex items-center gap-1">
          <AlertCircle className="w-3 h-3" />
          Buka shift kasir untuk menyetujui pesanan
        </p>
      )}

      {/* Reject form inline */}
      {showReject && (
        <RejectForm
          onSubmit={handleReject}
          onCancel={() => setShowReject(false)}
          loading={rejecting}
        />
      )}
    </div>
  )
}

// ── Status filter tabs ────────────────────────────────────────────────────────

type FilterTab = 'ALL' | WAOrderStatus

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'ALL',              label: 'Semua'     },
  { id: 'PENDING_APPROVAL', label: 'Menunggu'  },
  { id: 'APPROVED',         label: 'Disetujui' },
  { id: 'REJECTED',         label: 'Ditolak'   },
]

// ── Main page ─────────────────────────────────────────────────────────────────

export default function WAOrdersPage() {
  const qc = useQueryClient()
  const { shift, fetch: fetchShift } = useShiftStore()
  const [filter, setFilter] = useState<FilterTab>('ALL')
  const [newIds, setNewIds] = useState<Set<string>>(new Set())
  const [newBadge, setNewBadge] = useState(0)
  const [botOnline, setBotOnline] = useState<boolean | null>(null)
  const botNumber = process.env['NEXT_PUBLIC_WA_BOT_NUMBER'] ?? ''

  useEffect(() => { fetchShift() }, [fetchShift])

  // ── Data fetching ──────────────────────────────────────────────
  const { data: orders = [], isLoading } = useQuery<WAOrder[]>({
    queryKey: ['wa-orders-all'],
    queryFn: async () => {
      const res = await api.get('/wa-orders')
      return (res.data.items ?? res.data) as WAOrder[]
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  })

  // ── Socket.io ─────────────────────────────────────────────────
  useEffect(() => {
    const socket = getSocket('OWNER')

    socket.on('connect', () => setBotOnline(true))
    socket.on('disconnect', () => setBotOnline(false))
    if (socket.connected) setBotOnline(true)

    const onNew = (data: { orderId?: string }) => {
      qc.invalidateQueries({ queryKey: ['wa-orders-all'] })
      setNewBadge((n) => n + 1)
      setFilter('PENDING_APPROVAL')         // auto-switch to Menunggu tab
      if (data?.orderId) {
        setNewIds((prev) => new Set([...prev, data.orderId!]))
        // Clear "new" highlight after 30s
        setTimeout(() => {
          setNewIds((prev) => {
            const next = new Set(prev)
            next.delete(data.orderId!)
            return next
          })
        }, 30_000)
      }
    }

    const onApproved = () => {
      qc.invalidateQueries({ queryKey: ['wa-orders-all'] })
    }

    socket.on('wa_order:new', onNew)
    socket.on('wa_order:approved', onApproved)
    return () => {
      socket.off('wa_order:new', onNew)
      socket.off('wa_order:approved', onApproved)
    }
  }, [qc])

  // ── Mutations ─────────────────────────────────────────────────
  const approveMutation = useMutation({
    mutationFn: (orderId: string) =>
      api.post(`/wa-orders/${orderId}/approve`, { shiftId: shift!.id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wa-orders-all'] }),
  })

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.post(`/wa-orders/${id}/reject`, { reason }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['wa-orders-all'] }),
  })

  // ── Derived ───────────────────────────────────────────────────
  const pendingCount  = orders.filter((o) => o.status === 'PENDING_APPROVAL').length
  const approvedCount = orders.filter((o) => o.status === 'APPROVED').length
  const rejectedCount = orders.filter((o) => o.status === 'REJECTED').length

  const counts: Record<FilterTab, number> = {
    ALL:              orders.length,
    PENDING_APPROVAL: pendingCount,
    APPROVED:         approvedCount,
    REJECTED:         rejectedCount,
  }

  const filtered =
    filter === 'ALL' ? orders : orders.filter((o) => o.status === filter)

  // Sort: newest first, pending on top
  const sorted = [...filtered].sort((a, b) => {
    if (a.status === 'PENDING_APPROVAL' && b.status !== 'PENDING_APPROVAL') return -1
    if (b.status === 'PENDING_APPROVAL' && a.status !== 'PENDING_APPROVAL') return 1
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  })

  function clearBadge() {
    setNewBadge(0)
  }

  return (
    <div>
      {/* ── Header ──────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-5">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center">
              <MessageCircle className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[18px] font-extrabold text-slate-900">Pesanan WhatsApp</h1>
                {newBadge > 0 && (
                  <button
                    onClick={clearBadge}
                    className="flex items-center gap-1 bg-red-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full leading-none hover:bg-red-600 transition-colors"
                  >
                    {newBadge} baru
                    <X className="w-2.5 h-2.5" />
                  </button>
                )}
              </div>
              {/* Bot info row */}
              <div className="flex items-center gap-2 mt-0.5">
                {botOnline === null ? null : botOnline ? (
                  <span className="flex items-center gap-1 text-[10px] text-emerald-600 font-semibold">
                    <Wifi className="w-3 h-3" /> Socket terhubung
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-[10px] text-red-500 font-semibold">
                    <WifiOff className="w-3 h-3" /> Terputus
                  </span>
                )}
                {botNumber && (
                  <>
                    <span className="text-[10px] text-slate-300">·</span>
                    <span className="text-[10px] text-slate-400">Bot: {fmtPhone(botNumber)}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Shift status */}
        {!shift ? (
          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            <p className="text-[11px] text-amber-700 font-semibold">Belum ada shift aktif</p>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
            <p className="text-[11px] text-emerald-700 font-semibold">
              Shift: {shift.kasir.name}
            </p>
          </div>
        )}
      </div>

      {/* ── Stats row ───────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-2 mb-5">
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5 text-center">
          <p className="text-[22px] font-extrabold text-amber-700 tabular-nums">{pendingCount}</p>
          <p className="text-[10px] text-amber-500 font-semibold">Menunggu</p>
        </div>
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5 text-center">
          <p className="text-[22px] font-extrabold text-emerald-700 tabular-nums">{approvedCount}</p>
          <p className="text-[10px] text-emerald-500 font-semibold">Disetujui</p>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-center">
          <p className="text-[22px] font-extrabold text-slate-500 tabular-nums">{rejectedCount}</p>
          <p className="text-[10px] text-slate-400 font-semibold">Ditolak</p>
        </div>
      </div>

      {/* ── Filter tabs ─────────────────────────────────────────── */}
      <div className="flex gap-1.5 mb-4 overflow-x-auto pb-0.5">
        {FILTER_TABS.map(({ id, label }) => {
          const count = counts[id]
          const isActive = filter === id
          const isPending = id === 'PENDING_APPROVAL' && pendingCount > 0
          return (
            <button
              key={id}
              onClick={() => setFilter(id)}
              className={[
                'shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold border transition-colors',
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : isPending
                  ? 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
                  : 'bg-white text-slate-500 border-slate-200 hover:border-slate-400 hover:text-slate-700',
              ].join(' ')}
            >
              {label}
              {count > 0 && (
                <span
                  className={`text-[10px] font-black min-w-[18px] h-[18px] flex items-center justify-center rounded-full px-1 ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : isPending
                      ? 'bg-amber-200 text-amber-800'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* ── Order list ──────────────────────────────────────────── */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="border border-slate-200 rounded-xl p-4 animate-pulse">
              <div className="flex justify-between mb-3">
                <div className="space-y-1.5">
                  <div className="h-4 bg-slate-100 rounded w-36" />
                  <div className="h-2.5 bg-slate-100 rounded w-24" />
                </div>
                <div className="h-5 w-20 bg-slate-100 rounded" />
              </div>
              <div className="space-y-1.5 mb-3">
                <div className="h-3 bg-slate-100 rounded w-full" />
                <div className="h-3 bg-slate-100 rounded w-4/5" />
              </div>
              <div className="h-8 bg-slate-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <div className="text-center py-16">
          <MessageCircle className="w-10 h-10 text-slate-200 mx-auto mb-3" />
          <p className="text-[13px] font-medium text-slate-400">
            {filter === 'ALL' ? 'Belum ada pesanan WA' : `Tidak ada pesanan ${FILTER_TABS.find((t) => t.id === filter)?.label.toLowerCase()}`}
          </p>
          <p className="text-[11px] text-slate-300 mt-1">
            Pesanan masuk dari bot WA akan muncul di sini
          </p>
          {filter !== 'ALL' && (
            <button
              onClick={() => setFilter('ALL')}
              className="mt-3 text-[11px] text-slate-500 hover:text-slate-900 underline-offset-2 hover:underline"
            >
              Lihat semua pesanan
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              isNew={newIds.has(order.id)}
              onApprove={() => approveMutation.mutateAsync(order.id)}
              onReject={(reason) => rejectMutation.mutateAsync({ id: order.id, reason })}
            />
          ))}
        </div>
      )}

      {/* ── Load more / pagination hint ─────────────────────────── */}
      {sorted.length > 0 && (
        <div className="text-center mt-6 pb-2">
          <p className="text-[11px] text-slate-400">
            Menampilkan {sorted.length} pesanan
            {filter !== 'ALL' && ` (filter: ${FILTER_TABS.find((t) => t.id === filter)?.label})`}
          </p>
        </div>
      )}
    </div>
  )
}
