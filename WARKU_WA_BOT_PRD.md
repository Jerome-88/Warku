# WARKU — WhatsApp Chatbot Module
## Product Requirements Document & Agent Implementation Prompt
**v1.0 | Baca sebelum menulis satu baris kode pun.**

---

## 1. Ringkasan

Modul WA bot adalah lapisan otomasi komunikasi pelanggan di sistem Warku. Bot menerima pesan WhatsApp dari pelanggan, memproses order menggunakan natural language (Claude API), menyimpan pesanan ke database, dan mengirimkan notifikasi real-time ke owner tanpa admin manusia.

**Referensi sistem utama:** `WARKU_PRD_v1.0.md` dan `CLAUDE.md`

**Scope dokumen ini:** Hanya modul WA bot (`apps/api/src/wa/`). Database schema dan backend API sudah ada di sistem utama.

---

## 2. File yang Harus Dibuat

```
apps/api/src/wa/
├── baileys.client.ts     # Koneksi WebSocket ke WA servers
├── session.service.ts    # CRUD state percakapan di Redis
├── claude.service.ts     # Claude API + katalog cache
├── message.handler.ts    # Router utama semua pesan masuk
└── order.handler.ts      # Buat wa_order + notif owner
```

Setelah semua file jadi, satu baris di `apps/api/src/app.ts`:
```typescript
app.ready(async () => { await startBaileys() })
```

---

## 3. Dependencies

```bash
pnpm add @whiskeysockets/baileys @hapi/boom pino
```

Package yang sudah ada dan dipakai: `@anthropic-ai/sdk`, `ioredis`, `@prisma/client`, `socket.io`.

---

## 4. Environment Variables

```bash
# Wajib ada sebelum bot bisa jalan
WA_SESSION_PATH="./wa-session"
WA_OWNER_NOTIFY_NUMBER="628xxxxxxxxx"     # nomor pribadi owner TANPA +
WA_CLAUDE_RATE_LIMIT_PER_HOUR="10"
WA_BOT_NUMBER=""                           # diisi setelah scan QR pertama kali

ANTHROPIC_API_KEY="sk-ant-api03-xxxx"
ANTHROPIC_MODEL="claude-haiku-4-5-20251001"

STORE_NAME="Toko Sembako Ibu Tante"
STORE_LOCATION="Jakarta"
```

---

## 5. State Machine

Setiap pelanggan punya satu state aktif yang disimpan di Redis.

```
IDLE
  ← awal / TTL expired / setelah batal
  → ACTIVE           : pesan apapun diterima

ACTIVE
  → ORDER_BUILDING   : Claude intent ADD_TO_CART
  → ACTIVE           : Claude intent CHECK_STOCK / OTHER

ORDER_BUILDING
  → ORDER_BUILDING   : tambah item lagi (ADD_TO_CART)
  → AWAITING_CONFIRM : Claude intent CONFIRM_ORDER
  → IDLE             : customer kirim "batal"

AWAITING_CONFIRM
  → ORDER_PLACED     : customer konfirmasi ("iya", "jadi", "lanjut", "ok")
  → ORDER_BUILDING   : customer mau ubah ("tunggu", "ganti", "tambah dulu")
  → IDLE             : customer kirim "batal"

ORDER_PLACED
  → IDLE             : owner approve/reject dari dashboard (auto-reset oleh system)
  → IDLE             : TTL 24 jam expired
```

**Aturan state:**
- State `ORDER_PLACED` tidak bisa diedit customer. Kalau customer kirim pesan lagi, bot balas: *"Pesananmu sedang diproses. Tunggu konfirmasi dari toko ya 😊"*
- Kata kunci `batal/cancel/stop` selalu reset ke IDLE dari state manapun.
- TTL session: 24 jam dari `lastActive`. Setiap pesan masuk refresh TTL.

---

## 6. Session Data Schema

```typescript
// Disimpan di Redis key: wa:session:{phone}
interface WaSession {
  state: 'IDLE' | 'ACTIVE' | 'ORDER_BUILDING' | 'AWAITING_CONFIRM' | 'ORDER_PLACED'
  cart: Array<{
    productId: string
    name: string
    qty: number
    price: number      // harga RETAIL saat customer add to cart
  }>
  history: Array<{
    role: 'user' | 'assistant'
    content: string
  }>
  lastActive: number   // Date.now()
}
```

**Aturan history:** Simpan maksimal 18 item (9 turns user+assistant). Slice ke `slice(-18)` sebelum kirim ke Claude dan sebelum simpan ke Redis.

---

## 7. Implementasi File per File

### 7.1 `baileys.client.ts`

```typescript
import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'
import pino from 'pino'
import { handleIncomingMessage } from './message.handler'

let sock: ReturnType<typeof makeWASocket> | null = null

export async function startBaileys(): Promise<void> {
  const { state, saveCreds } = await useMultiFileAuthState(
    process.env.WA_SESSION_PATH!
  )
  const { version } = await fetchLatestBaileysVersion()

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: true,
    generateHighQualityLinkPreview: false,
    logger: pino({ level: 'silent' }),
  })

  sock.ev.on('creds.update', saveCreds)

  sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'close') {
      const code = (lastDisconnect?.error as Boom)?.output?.statusCode
      if (code === DisconnectReason.loggedOut) {
        console.error('[WA] Logged out — hapus folder wa-session dan restart server')
        process.exit(1)
      }
      console.warn('[WA] Disconnected, reconnecting...')
      startBaileys()
    }
    if (connection === 'open') {
      console.log('[WA] ✓ WhatsApp bot connected')
    }
  })

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      if (msg.key.remoteJid?.endsWith('@g.us')) continue  // ABAIKAN: grup
      if (msg.key.fromMe) continue                         // ABAIKAN: pesan sendiri
      if (!msg.message) continue                           // ABAIKAN: pesan kosong
      // Jalankan handler secara non-blocking
      handleIncomingMessage(sock!, msg).catch(err =>
        console.error('[WA] Unhandled error in message handler:', err)
      )
    }
  })
}

export function getSocket(): ReturnType<typeof makeWASocket> {
  if (!sock) throw new Error('Baileys socket belum diinisialisasi')
  return sock
}
```

**Critical:** Tiga filter (`@g.us`, `fromMe`, `!msg.message`) WAJIB ada. Tanpa ini bot akan membalas pesan grup dan pesan dirinya sendiri, menghabiskan quota Claude dan bisa kena ban.

---

### 7.2 `session.service.ts`

```typescript
import { redis } from '../plugins/redis.plugin'

const SESSION_TTL_SECONDS = 60 * 60 * 24  // 24 jam

export interface WaSession {
  state: 'IDLE' | 'ACTIVE' | 'ORDER_BUILDING' | 'AWAITING_CONFIRM' | 'ORDER_PLACED'
  cart: Array<{ productId: string; name: string; qty: number; price: number }>
  history: Array<{ role: 'user' | 'assistant'; content: string }>
  lastActive: number
}

const DEFAULT_SESSION: WaSession = {
  state: 'IDLE',
  cart: [],
  history: [],
  lastActive: Date.now(),
}

export async function getSession(phone: string): Promise<WaSession> {
  const raw = await redis.get(`wa:session:${phone}`)
  if (!raw) return { ...DEFAULT_SESSION }
  return JSON.parse(raw) as WaSession
}

export async function setSession(phone: string, session: WaSession): Promise<void> {
  const updated = { ...session, lastActive: Date.now() }
  // Selalu trim history sebelum simpan
  updated.history = updated.history.slice(-18)
  await redis.setex(`wa:session:${phone}`, SESSION_TTL_SECONDS, JSON.stringify(updated))
}

export async function clearSession(phone: string): Promise<void> {
  await redis.del(`wa:session:${phone}`)
}
```

---

### 7.3 `claude.service.ts`

```typescript
import Anthropic from '@anthropic-ai/sdk'
import { redis } from '../plugins/redis.plugin'
import { prisma } from '../plugins/prisma.plugin'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })
const CATALOG_TTL = 300  // 5 menit

export interface ClaudeResponse {
  intent: 'ADD_TO_CART' | 'CONFIRM_ORDER' | 'CHECK_STOCK' | 'CANCEL' | 'OTHER'
  items: Array<{ product_id: string; qty: number }>
  message: string
}

export async function getCatalog(): Promise<any[]> {
  const cached = await redis.get('wa:catalog')
  if (cached) return JSON.parse(cached)

  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: {
      prices: { where: { tier: 'RETAIL', isActive: true }, orderBy: { minQty: 'asc' } },
    },
  })

  // Hitung current_stock dari stock_movements
  const stockMap = await prisma.stockMovement.groupBy({
    by: ['productId'],
    _sum: { qtyChange: true },
  })

  const catalog = products.map(p => {
    const stockEntry = stockMap.find(s => s.productId === p.id)
    const currentStock = Number(stockEntry?._sum.qtyChange ?? 0)
    return {
      id: p.id,
      name: p.name,
      unit: p.unit,
      retail_price: Number(p.prices[0]?.price ?? 0),
      current_stock: Math.max(0, currentStock),
    }
  })

  await redis.setex('wa:catalog', CATALOG_TTL, JSON.stringify(catalog))
  return catalog
}

// Panggil ini setelah setiap pembelian stok masuk agar cache refresh
export async function invalidateCatalogCache(): Promise<void> {
  await redis.del('wa:catalog')
}

export function buildSystemPrompt(catalog: any[]): string {
  const storeName = process.env.STORE_NAME || 'toko sembako'
  const storeLocation = process.env.STORE_LOCATION || ''

  return `Kamu adalah asisten customer service ${storeName}${storeLocation ? ` di ${storeLocation}` : ''}.
Tugasmu: bantu pelanggan cek stok, cek harga, dan pesan barang.

KATALOG PRODUK SAAT INI (diperbarui setiap 5 menit):
${JSON.stringify(catalog)}
Format: [{ id, name, unit, retail_price, current_stock }]

ATURAN KETAT:
1. Hanya bahas produk yang ada di katalog. Kalau tidak ada, bilang tidak tersedia.
2. Kalau current_stock = 0, bilang habis dan jangan masukkan ke cart.
3. Selalu tampilkan ringkasan order + total sebelum CONFIRM_ORDER.
4. Balas dalam Bahasa Indonesia yang natural dan ramah (boleh gaul).
5. Jangan bahas hal di luar belanja toko ini.
6. Kalau pelanggan mau beli tapi kata-katanya ambigu, tanya klarifikasi.

FORMAT RESPONS (selalu JSON valid, tidak ada teks di luar JSON):
{
  "intent": "ADD_TO_CART | CONFIRM_ORDER | CHECK_STOCK | CANCEL | OTHER",
  "items": [{ "product_id": "uuid", "qty": 1 }],
  "message": "balasan yang akan dikirim ke pelanggan"
}

- ADD_TO_CART: pelanggan menambah barang ke keranjang
- CONFIRM_ORDER: pelanggan siap pesan (setelah ringkasan ditampilkan)
- CHECK_STOCK: pelanggan hanya tanya stok/harga tanpa beli
- CANCEL: pelanggan mau batalkan
- OTHER: pesan tidak terkait belanja
`
}

export async function askClaude(
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string
): Promise<ClaudeResponse> {
  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL!,
    max_tokens: 600,
    system: systemPrompt,
    messages: [
      ...history.slice(-18),
      { role: 'user', content: userMessage },
    ],
  })

  const text = response.content[0].type === 'text' ? response.content[0].text : ''

  try {
    const parsed = JSON.parse(text.trim())
    // Validasi minimal
    if (!parsed.intent || !parsed.message) throw new Error('Invalid response shape')
    return {
      intent: parsed.intent,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      message: parsed.message,
    }
  } catch {
    // Response tidak valid JSON — treat sebagai pesan teks biasa
    return { intent: 'OTHER', items: [], message: text }
  }
}
```

---

### 7.4 `message.handler.ts`

```typescript
import type { WASocket, WAMessage } from '@whiskeysockets/baileys'
import { redis } from '../plugins/redis.plugin'
import { getSession, setSession, clearSession } from './session.service'
import { getCatalog, buildSystemPrompt, askClaude } from './claude.service'
import { createWaOrder } from './order.handler'

const CANCEL_REGEX = /\b(batal|cancel|stop|keluar)\b/i
const CONFIRM_REGEX = /\b(iya|jadi|lanjut|ok|oke|confirm|konfirmasi|ya)\b/i
const MODIFY_REGEX = /\b(tunggu|ganti|ubah|hapus|kurangi|tambah dulu)\b/i

export async function handleIncomingMessage(
  sock: WASocket,
  msg: WAMessage
): Promise<void> {
  const jid = msg.key.remoteJid!
  const phone = jid.replace('@s.whatsapp.net', '')

  // Ekstrak teks dari berbagai tipe pesan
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

  const rateLimit = Number(process.env.WA_CLAUDE_RATE_LIMIT_PER_HOUR ?? 10)
  if (callCount > rateLimit) {
    await sock.sendMessage(jid, {
      text: 'Terlalu banyak pesan. Silakan coba lagi dalam beberapa menit 🙏',
    })
    return
  }

  const session = await getSession(phone)

  // Handle cancel dari semua state
  if (CANCEL_REGEX.test(text)) {
    await clearSession(phone)
    await sock.sendMessage(jid, {
      text: 'Oke, pesanan dibatalkan ya 👍\nAda yang bisa dibantu lagi?',
    })
    return
  }

  // Blok pesan baru kalau order sudah diplace
  if (session.state === 'ORDER_PLACED') {
    await sock.sendMessage(jid, {
      text: 'Pesananmu sedang menunggu konfirmasi dari toko.\nSabar ya kak 😊\nKetik "batal" kalau mau membatalkan pesanan.',
    })
    return
  }

  // Fallback reply (dipakai kalau Claude gagal)
  let reply = 'Maaf, asisten sedang sibuk 🙏\n\nKetik:\n1 = Cek stok\n2 = Cek harga\n3 = Pesan barang'
  let newState = session.state
  let newCart = [...session.cart]

  try {
    const catalog = await getCatalog()
    const systemPrompt = buildSystemPrompt(catalog)
    const result = await askClaude(systemPrompt, session.history, text)

    reply = result.message

    switch (result.intent) {
      case 'ADD_TO_CART': {
        for (const item of result.items) {
          const product = catalog.find((p: any) => p.id === item.product_id)
          if (!product || product.current_stock <= 0) continue

          const qty = Math.max(1, Number(item.qty) || 1)
          const existing = newCart.find(c => c.productId === item.product_id)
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
          // Keranjang kosong — arahkan untuk pilih produk dulu
          reply = 'Keranjangmu masih kosong. Mau pesan apa kak?'
          newState = 'ACTIVE'
        } else {
          // Cek apakah Claude sudah tampilkan ringkasan (AWAITING_CONFIRM state)
          if (session.state === 'AWAITING_CONFIRM') {
            const order = await createWaOrder(phone, newCart)
            newCart = []
            newState = 'ORDER_PLACED'
            reply =
              result.message +
              `\n\n📦 *No. Pesanan: #${order.id.slice(-6).toUpperCase()}*\n` +
              `Toko akan konfirmasi sebentar ya kak 😊`
          } else {
            // Belum di AWAITING_CONFIRM — Claude harusnya tampilkan ringkasan dulu
            newState = 'AWAITING_CONFIRM'
          }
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
        if (session.state === 'IDLE') newState = 'ACTIVE'
        break
      }
    }

    // Update history dan simpan session
    const newHistory = [
      ...session.history.slice(-18),
      { role: 'user' as const, content: text },
      { role: 'assistant' as const, content: reply },
    ]
    await setSession(phone, { state: newState, cart: newCart, history: newHistory, lastActive: Date.now() })

  } catch (err) {
    console.error('[WA message handler] Error:', err)
    // Fallback reply sudah di-set di atas
  }

  await sock.sendMessage(jid, { text: reply })
}
```

---

### 7.5 `order.handler.ts`

```typescript
import { prisma } from '../plugins/prisma.plugin'
import { getIO } from '../plugins/socket.plugin'
import { getSocket } from './baileys.client'

interface CartItem {
  productId: string
  name: string
  qty: number
  price: number
}

export async function createWaOrder(phone: string, cart: CartItem[]) {
  const total = cart.reduce((sum, item) => sum + item.price * item.qty, 0)

  const order = await prisma.wAOrder.create({
    data: {
      customerPhone: phone,
      status: 'PENDING_APPROVAL',
      itemsSnapshot: cart as any,
      total,
    },
  })

  // 1. Notif real-time ke owner dashboard via Socket.io
  try {
    getIO().to('owner-room').emit('wa_order:new', {
      orderId: order.id,
      customerPhone: phone,
      total,
      itemsCount: cart.length,
      createdAt: order.createdAt,
    })
  } catch (err) {
    console.error('[WA order] Socket.io emit error:', err)
  }

  // 2. WA message ke nomor pribadi owner
  const ownerNumber = process.env.WA_OWNER_NOTIFY_NUMBER
  if (ownerNumber) {
    try {
      const itemLines = cart.map(i => `• ${i.name} ×${i.qty} = Rp ${(i.price * i.qty).toLocaleString('id-ID')}`).join('\n')
      await getSocket().sendMessage(`${ownerNumber}@s.whatsapp.net`, {
        text:
          `🛒 *Order baru masuk!*\n\n` +
          `📱 Dari: ${phone}\n` +
          `${itemLines}\n\n` +
          `*Total: Rp ${total.toLocaleString('id-ID')}*\n\n` +
          `Buka dashboard untuk setujui atau tolak pesanan.`,
      })
    } catch (err) {
      console.error('[WA order] Gagal kirim notif ke owner:', err)
    }
  }

  return order
}

// Dipanggil dari PATCH /api/v1/wa-orders/:id/approve
export async function sendOrderConfirmation(
  customerPhone: string,
  orderId: string,
  cart: CartItem[]
) {
  const itemLines = cart.map(i => `• ${i.name} ×${i.qty}`).join('\n')
  const total = cart.reduce((s, i) => s + i.price * i.qty, 0)

  try {
    await getSocket().sendMessage(`${customerPhone}@s.whatsapp.net`, {
      text:
        `✅ *Pesanan dikonfirmasi!*\n\n` +
        `No. #${orderId.slice(-6).toUpperCase()}\n` +
        `${itemLines}\n\n` +
        `Total: Rp ${total.toLocaleString('id-ID')}\n\n` +
        `Silakan datang ke toko atau tunggu pengiriman.\nTerima kasih kak 😊`,
    })
  } catch (err) {
    console.error('[WA order] Gagal kirim konfirmasi ke customer:', err)
  }
}

// Dipanggil dari PATCH /api/v1/wa-orders/:id/reject
export async function sendOrderRejection(
  customerPhone: string,
  reason?: string
) {
  try {
    await getSocket().sendMessage(`${customerPhone}@s.whatsapp.net`, {
      text:
        `❌ *Pesanan tidak dapat diproses*\n\n` +
        (reason ? `Alasan: ${reason}\n\n` : '') +
        `Silakan hubungi kami untuk info lebih lanjut.`,
    })
  } catch (err) {
    console.error('[WA order] Gagal kirim rejection ke customer:', err)
  }
}
```

---

## 8. Integrasi dengan Approval Flow

Ketika owner approve dari dashboard (`PATCH /api/v1/wa-orders/:id/approve`), tambahkan ini di service-nya:

```typescript
import { sendOrderConfirmation } from '../wa/order.handler'

// Di dalam wa-orders.service.ts setelah transaction berhasil dibuat:
const itemsSnapshot = waOrder.itemsSnapshot as CartItem[]
await sendOrderConfirmation(waOrder.customerPhone, waOrder.id, itemsSnapshot)
```

Ketika owner reject:
```typescript
import { sendOrderRejection } from '../wa/order.handler'

await sendOrderRejection(waOrder.customerPhone, input.reason)
```

---

## 9. Cache Invalidation

Panggil ini setiap kali ada perubahan produk atau stok masuk:

```typescript
import { invalidateCatalogCache } from '../wa/claude.service'

// Di products.service.ts setelah update produk:
await invalidateCatalogCache()

// Di inventory.service.ts setelah batch stok masuk:
await invalidateCatalogCache()
```

---

## 10. Business Rules — WAJIB Dipatuhi

```
1. Tiga filter Baileys WAJIB ada:
   - @g.us (grup): skip tanpa balas
   - fromMe (pesan sendiri): skip tanpa balas
   - !msg.message (kosong): skip tanpa balas

2. Rate limit per nomor:
   - Max N panggilan Claude per jam (N = WA_CLAUDE_RATE_LIMIT_PER_HOUR)
   - Counter di Redis: INCR + EXPIRE 3600 per nomor
   - Kalau exceeded: balas pesan throttle, JANGAN panggil Claude

3. State ORDER_PLACED adalah terminal state dari sisi customer.
   Customer tidak bisa modifikasi. Hanya owner yang bisa ubah via dashboard.

4. Cart dalam session HANYA berisi produk dengan current_stock > 0.
   Produk habis TIDAK boleh masuk cart meskipun customer request.

5. CONFIRM_ORDER hanya boleh diproses kalau state = AWAITING_CONFIRM.
   Kalau Claude return CONFIRM_ORDER tapi state masih ORDER_BUILDING,
   berarti Claude belum tampilkan ringkasan — set state ke AWAITING_CONFIRM
   dan biarkan balasan Claude yang berisi ringkasan dikirim dulu.

6. Fallback wajib ada: kalau Claude API error/timeout (>5 detik),
   kirim menu teks manual. JANGAN biarkan pelanggan tidak dapat balasan.

7. Delay antara pesan broadcast: minimum 1 detik per pesan
   untuk menghindari spam filter WhatsApp.

8. Session history maksimal 18 entry (9 turns).
   Selalu slice(-18) sebelum kirim ke Claude DAN sebelum simpan ke Redis.
```

---

## 11. First Run — Setup QR

```bash
# 1. Pastikan Redis dan PostgreSQL jalan
docker-compose up -d

# 2. Jalankan server
pnpm dev

# 3. QR muncul di terminal:
#    ████████████
#    █ ▄▄▄▄▄ █▀▀
#    ...

# 4. Buka WA di HP nomor bot → Setelan → Perangkat Tertaut → Tautkan → Scan

# 5. Terminal akan print: ✓ WhatsApp bot connected
# 6. Session tersimpan di ./wa-session/ — tidak perlu scan ulang
```

**Kalau perlu reset:** Hapus folder `wa-session/` dan restart server. QR akan muncul lagi.

---

## 12. Testing Manual

Kirim pesan berikut dari HP lain ke nomor bot dan verifikasi response:

| Pesan Customer | Expected Response |
|---|---|
| `halo` | Sambutan, tanya mau apa |
| `ada minyak goreng ga?` | Cek katalog, info stok dan harga |
| `mau beli beras 5kg` | ADD_TO_CART, konfirmasi barang masuk keranjang |
| `mau tambah indomie 3 bungkus` | ADD_TO_CART, cart terupdate |
| `lihat pesanan` atau `selesai` | Ringkasan cart + total |
| `iya jadi` | ORDER_PLACED, dapat nomor pesanan |
| `batal` | Session di-reset, kembali ke IDLE |
| `produk yang ga ada` | Bot bilang tidak tersedia |
| Kirim 11 pesan berturut-turut | Pesan ke-11 dapat throttle message |

---

## 13. Contoh Percakapan End-to-End

```
Customer: kak ada beras ga?
Bot: Ada kak! Beras tersedia:
     • Beras Premium 5kg — Rp 65.000 (stok: 20)
     • Beras Medium 5kg — Rp 55.000 (stok: 7)
     Mau pesan yang mana?

Customer: yang premium 2 bungkus sama minyak goreng 2L
Bot: Oke, sudah kita masukkan ke keranjang:
     🛒 Keranjangmu sekarang:
     • Beras Premium 5kg ×2 — Rp 130.000
     • Minyak Goreng 2L ×1 — Rp 28.000
     ————————
     Total: Rp 158.000
     Mau lanjut pesan? 😊

Customer: jadi
Bot: ✅ Pesanan dikonfirmasi!
     📦 No. Pesanan: #A3F7B2
     Tunggu konfirmasi dari toko ya kak 😊

[Owner dapat notif WA + dashboard update real-time]
[Owner klik Approve di dashboard]

Bot ke customer: ✅ Pesanan dikonfirmasi!
     No. #A3F7B2
     • Beras Premium 5kg ×2
     • Minyak Goreng 2L ×1
     Total: Rp 158.000
     Silakan datang ke toko. Terima kasih kak 😊
```

---

## 14. Reporting Format untuk Agent

Setelah setiap file selesai dibuat:

```
✅ [nama_file.ts] selesai
   Fungsi: [list fungsi yang dibuat]
   Test: kirim [pesan test] ke bot → expected: [response]
   Next: [file berikutnya]
```

Kalau ada keputusan yang tidak dicakup dokumen ini, **stop dan tanya** sebelum implement.

---

*WARKU WA Bot PRD v1.0 — Bagian dari sistem WARKU. Baca WARKU_PRD_v1.0.md untuk context lengkap.*
