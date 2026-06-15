import type { WAMessage } from '@whiskeysockets/baileys'
import redis from '../lib/redis.js'
import { getSession, setSession, clearSession } from './session.service.js'
import { getCatalog, buildSystemPrompt, askClaude } from './claude.service.js'
import { createWaOrder } from './order.handler.js'

import type { WaSession } from './session.service.js'

type WASocket = Awaited<ReturnType<typeof import('@whiskeysockets/baileys').default>>

const CANCEL_REGEX = /\b(batal|cancel|stop|keluar)\b/i
const CONFIRM_REGEX = /\b(iya|jadi|lanjut|ok|oke|confirm|konfirmasi|ya)\b/i
const MODIFY_REGEX = /\b(tunggu|ganti|ubah|hapus|kurangi|tambah dulu)\b/i

export async function handleIncomingMessage(sock: WASocket, msg: WAMessage): Promise<void> {
  const jid = msg.key.remoteJid!

  // Hard constraints — tiga filter WAJIB ada
  if (jid.endsWith('@g.us')) return          // ABAIKAN: grup
  if (msg.key.fromMe) return                  // ABAIKAN: pesan sendiri
  if (!msg.message) return                    // ABAIKAN: pesan kosong

  const phone = jid.replace('@s.whatsapp.net', '')

  const text =
    msg.message?.conversation ??
    msg.message?.extendedTextMessage?.text ??
    msg.message?.buttonsResponseMessage?.selectedDisplayText ??
    ''

  if (!text.trim()) return

  // Rate limiting: max N panggilan Claude per jam per nomor
  const rateLimitKey = `wa:rl:${phone}`
  const callCount = await redis.incr(rateLimitKey)
  if (callCount === 1) await redis.expire(rateLimitKey, 3600)

  const rateLimit = Number(process.env['WA_CLAUDE_RATE_LIMIT_PER_HOUR'] ?? 10)
  if (callCount > rateLimit) {
    await sock.sendMessage(jid, {
      text: 'Terlalu banyak pesan. Silakan coba lagi dalam beberapa menit 🙏',
    })
    return
  }

  const session = await getSession(phone)

  // Kata kunci batal selalu reset dari state manapun
  if (CANCEL_REGEX.test(text)) {
    await clearSession(phone)
    await sock.sendMessage(jid, {
      text: 'Oke, pesanan dibatalkan ya 👍\nAda yang bisa dibantu lagi?',
    })
    return
  }

  // ORDER_PLACED adalah terminal state dari sisi customer
  if (session.state === 'ORDER_PLACED') {
    await sock.sendMessage(jid, {
      text: 'Pesananmu sedang menunggu konfirmasi dari toko.\nSabar ya kak 😊\nKetik "batal" kalau mau membatalkan pesanan.',
    })
    return
  }

  // Fallback reply kalau Claude error/timeout
  let reply = 'Maaf, asisten sedang sibuk 🙏\n\nKetik:\n1 = Cek stok\n2 = Cek harga\n3 = Pesan barang'
  let newState: WaSession['state'] = session.state
  let newCart = [...session.cart]

  try {
    const catalog = await getCatalog()
    const systemPrompt = buildSystemPrompt(catalog)
    const result = await askClaude(systemPrompt, session.history, text)

    reply = result.message

    switch (result.intent) {
      case 'ADD_TO_CART': {
        for (const item of result.items) {
          const product = catalog.find((p) => p.id === item.product_id)
          if (!product || product.current_stock <= 0) continue

          const qty = Math.max(1, Number(item.qty) || 1)
          const existing = newCart.find((c) => c.productId === item.product_id)
          if (existing) {
            existing.qty += qty
          } else {
            newCart.push({
              productId: item.product_id,
              name: product.name,
              qty,
              price: product.retail_price,
            })
          }
        }
        newState = 'ORDER_BUILDING'
        break
      }

      case 'CONFIRM_ORDER': {
        if (newCart.length === 0) {
          reply = 'Keranjangmu masih kosong. Mau pesan apa kak?'
          newState = 'ACTIVE'
          break
        }

        if (session.state === 'AWAITING_CONFIRM') {
          // Customer sudah lihat ringkasan dan konfirmasi → buat order
          const order = await createWaOrder(phone, newCart)
          newCart = []
          newState = 'ORDER_PLACED'
          reply =
            result.message +
            `\n\n📦 *No. Pesanan: #${order.id.slice(-6).toUpperCase()}*\n` +
            `Toko akan konfirmasi sebentar ya kak 😊`
        } else {
          // Belum di AWAITING_CONFIRM — Claude perlu tampilkan ringkasan dulu
          newState = 'AWAITING_CONFIRM'
        }
        break
      }

      case 'CANCEL': {
        await clearSession(phone)
        await sock.sendMessage(jid, {
          text: 'Pesanan dibatalkan. Ada yang bisa dibantu lagi?',
        })
        return
      }

      case 'CHECK_STOCK':
      case 'OTHER':
      default: {
        // Jika AWAITING_CONFIRM dan customer minta ubah → kembali ke ORDER_BUILDING
        if (session.state === 'AWAITING_CONFIRM' && MODIFY_REGEX.test(text)) {
          newState = 'ORDER_BUILDING'
        } else if (session.state === 'IDLE') {
          newState = 'ACTIVE'
        }
        break
      }
    }

    // Simpan session dengan history terupdate
    const newHistory = [
      ...session.history,
      { role: 'user' as const, content: text },
      { role: 'assistant' as const, content: reply },
    ]
    await setSession(phone, {
      state: newState,
      cart: newCart,
      history: newHistory,
      lastActive: Date.now(),
    })
  } catch (err) {
    console.error('[WA message handler] Error:', err)
    // Fallback reply sudah di-set di atas, lanjut kirim
  }

  await sock.sendMessage(jid, { text: reply })
}
