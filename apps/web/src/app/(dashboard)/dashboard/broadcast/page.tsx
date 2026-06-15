'use client'

import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { MessageCircle, Send, Users, CreditCard, Phone, CheckCircle, AlertCircle } from 'lucide-react'
import { api } from '@/lib/api'

type Segment = 'ALL' | 'KASBON' | 'CUSTOM'

interface SendResult {
  sent: number
  failed: number
  errors: string[]
}

const SEGMENT_OPTIONS: Array<{ id: Segment; label: string; desc: string; icon: React.ElementType }> = [
  { id: 'ALL',    label: 'Semua Pelanggan',  desc: 'Kirim ke semua pelanggan dengan nomor WA terdaftar', icon: Users },
  { id: 'KASBON', label: 'Pelanggan Kasbon', desc: 'Hanya pelanggan yang memiliki utang kasbon aktif',    icon: CreditCard },
  { id: 'CUSTOM', label: 'Nomor Tertentu',   desc: 'Masukkan nomor secara manual (satu per baris)',       icon: Phone },
]

const TEMPLATES = [
  { label: 'Promo',    text: 'Halo! Kami punya promo spesial hari ini. Kunjungi toko kami atau hubungi kami untuk info lebih lanjut. 🎉' },
  { label: 'Pengingat Kasbon', text: 'Halo, kami ingin mengingatkan bahwa masih ada tagihan kasbon yang belum diselesaikan. Mohon segera hubungi kami. Terima kasih 🙏' },
  { label: 'Stok Baru',  text: 'Kabar baik! Stok produk baru sudah tersedia di toko kami. Segera kunjungi sebelum kehabisan! 📦' },
]

export default function BroadcastPage() {
  const [segment, setSegment] = useState<Segment>('ALL')
  const [message, setMessage] = useState('')
  const [customPhones, setCustomPhones] = useState('')
  const [result, setResult] = useState<SendResult | null>(null)

  const sendMutation = useMutation({
    mutationFn: async () => {
      const phones = segment === 'CUSTOM'
        ? customPhones.split('\n').map((p) => p.trim()).filter(Boolean)
        : undefined

      const res = await api.post('/wa-broadcast/send', {
        message,
        segment,
        ...(phones && { phones }),
      })
      return res.data as SendResult
    },
    onSuccess: (data) => {
      setResult(data)
    },
  })

  const canSend = message.trim().length > 0 &&
    (segment !== 'CUSTOM' || customPhones.trim().length > 0)

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <div className="w-9 h-9 bg-green-100 rounded-xl flex items-center justify-center">
          <MessageCircle className="w-5 h-5 text-green-600" />
        </div>
        <div>
          <h1 className="text-[18px] font-extrabold text-slate-900">Broadcast WhatsApp</h1>
          <p className="text-[12px] text-slate-400">Kirim pesan massal ke pelanggan via WA</p>
        </div>
      </div>

      {result ? (
        /* ── Result screen ───────────────────────────────── */
        <div className="max-w-md">
          <div className={`rounded-2xl border p-6 text-center ${
            result.failed === 0
              ? 'bg-emerald-50 border-emerald-200'
              : result.sent === 0
              ? 'bg-red-50 border-red-200'
              : 'bg-amber-50 border-amber-200'
          }`}>
            {result.sent > 0 ? (
              <CheckCircle className="w-10 h-10 text-emerald-600 mx-auto mb-3" />
            ) : (
              <AlertCircle className="w-10 h-10 text-red-600 mx-auto mb-3" />
            )}
            <h2 className="text-[16px] font-extrabold text-slate-900 mb-1">
              {result.sent > 0 ? 'Broadcast Terkirim!' : 'Gagal Mengirim'}
            </h2>
            <div className="flex justify-center gap-6 mt-4 text-center">
              <div>
                <p className="text-[22px] font-extrabold text-emerald-600">{result.sent}</p>
                <p className="text-[11px] text-slate-500">Berhasil</p>
              </div>
              <div className="w-px bg-slate-200" />
              <div>
                <p className="text-[22px] font-extrabold text-red-600">{result.failed}</p>
                <p className="text-[11px] text-slate-500">Gagal</p>
              </div>
            </div>
            {result.errors.length > 0 && (
              <div className="mt-4 text-left bg-white rounded-xl p-3 border border-amber-200">
                <p className="text-[11px] font-bold text-amber-700 mb-1">Nomor gagal:</p>
                {result.errors.map((p) => (
                  <p key={p} className="text-[11px] text-slate-600">{p}</p>
                ))}
              </div>
            )}
          </div>
          <button
            onClick={() => { setResult(null); setMessage(''); setCustomPhones('') }}
            className="mt-4 w-full py-2.5 border border-slate-200 text-slate-700 text-[13px] font-semibold rounded-xl hover:bg-slate-50 transition-colors"
          >
            Buat Broadcast Baru
          </button>
        </div>
      ) : (
        /* ── Compose form ────────────────────────────────── */
        <div className="max-w-lg space-y-5">
          {/* Segment selector */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="text-[13px] font-bold text-slate-900 mb-3">Target Penerima</h2>
            <div className="space-y-2">
              {SEGMENT_OPTIONS.map(({ id, label, desc, icon: Icon }) => (
                <label
                  key={id}
                  className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    segment === id
                      ? 'bg-slate-900 border-slate-900'
                      : 'border-slate-200 hover:border-slate-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="segment"
                    value={id}
                    checked={segment === id}
                    onChange={() => setSegment(id)}
                    className="sr-only"
                  />
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${segment === id ? 'text-white' : 'text-slate-400'}`} />
                  <div>
                    <p className={`text-[13px] font-semibold ${segment === id ? 'text-white' : 'text-slate-800'}`}>{label}</p>
                    <p className={`text-[11px] ${segment === id ? 'text-slate-300' : 'text-slate-400'}`}>{desc}</p>
                  </div>
                </label>
              ))}
            </div>

            {/* Custom phones input */}
            {segment === 'CUSTOM' && (
              <div className="mt-3">
                <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                  Nomor Telepon (satu per baris, format: 08xx atau 628xx)
                </label>
                <textarea
                  value={customPhones}
                  onChange={(e) => setCustomPhones(e.target.value)}
                  placeholder={'08123456789\n08987654321'}
                  rows={4}
                  className="w-full border border-slate-200 rounded-xl px-3 py-2 text-[12px] font-mono resize-none focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
                />
                <p className="text-[10px] text-slate-400 mt-1">
                  {customPhones.split('\n').filter((l) => l.trim()).length} nomor dimasukkan
                </p>
              </div>
            )}
          </div>

          {/* Message composer */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-[13px] font-bold text-slate-900">Pesan</h2>
              <span className={`text-[11px] tabular-nums ${message.length > 900 ? 'text-red-500' : 'text-slate-400'}`}>
                {message.length}/1000
              </span>
            </div>

            {/* Template pills */}
            <div className="flex gap-1.5 flex-wrap mb-3">
              {TEMPLATES.map((t) => (
                <button
                  key={t.label}
                  onClick={() => setMessage(t.text)}
                  className="text-[11px] font-medium px-2.5 py-1 bg-slate-100 text-slate-600 rounded-full hover:bg-slate-200 transition-colors"
                >
                  {t.label}
                </button>
              ))}
            </div>

            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value.slice(0, 1000))}
              placeholder="Ketik pesan broadcast di sini... Mendukung emoji dan newline."
              rows={6}
              className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-[13px] resize-none focus:outline-none focus:border-slate-900 focus:ring-1 focus:ring-slate-900/10"
            />

            {/* WA-style preview */}
            {message && (
              <div className="mt-3 bg-[#dcf8c6] rounded-2xl rounded-bl-sm px-3 py-2 max-w-xs ml-auto shadow-sm">
                <p className="text-[12px] text-slate-800 whitespace-pre-wrap break-words">{message}</p>
                <p className="text-[10px] text-slate-400 text-right mt-1">✓✓ Preview</p>
              </div>
            )}
          </div>

          {/* Error */}
          {sendMutation.isError && (
            <div className="flex items-start gap-3 bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <p className="text-[12px] text-red-700 font-medium">
                {sendMutation.error instanceof Error
                  ? sendMutation.error.message
                  : 'Gagal mengirim broadcast. Pastikan WhatsApp sudah terkoneksi.'}
              </p>
            </div>
          )}

          {/* Warning */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-[11px] text-amber-700">
            <p className="font-bold mb-0.5">Perhatian</p>
            <p>Pesan akan dikirim satu per satu dengan jeda 500ms. Jangan tutup halaman ini selama proses pengiriman. Pastikan nomor WA bot sudah terhubung.</p>
          </div>

          {/* Send button */}
          <button
            onClick={() => sendMutation.mutate()}
            disabled={!canSend || sendMutation.isPending}
            className="w-full flex items-center justify-center gap-2 py-3 bg-green-600 text-white text-[14px] font-bold rounded-2xl hover:bg-green-700 disabled:opacity-40 transition-colors"
          >
            {sendMutation.isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Mengirim broadcast...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Kirim Broadcast
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
