import { GoogleGenerativeAI } from '@google/generative-ai'
import redis from '../lib/redis.js'
import prisma from '../lib/prisma.js'

const genAI = new GoogleGenerativeAI(process.env['GEMINI_API_KEY']!)
const CATALOG_TTL = 300  // 5 menit

export interface ClaudeResponse {
  intent: 'ADD_TO_CART' | 'CONFIRM_ORDER' | 'CHECK_STOCK' | 'CANCEL' | 'OTHER'
  items: Array<{ product_id: string; qty: number }>
  message: string
}

export interface CatalogItem {
  id: string
  name: string
  unit: string
  retail_price: number
  current_stock: number
}

export async function getCatalog(): Promise<CatalogItem[]> {
  const cached = await redis.get('wa:catalog')
  if (cached) return JSON.parse(cached) as CatalogItem[]

  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: {
      prices: { where: { tier: 'RETAIL', isActive: true }, orderBy: { minQty: 'asc' } },
    },
  })

  const stockMap = await prisma.stockMovement.groupBy({
    by: ['productId'],
    _sum: { qtyChange: true },
  })

  const catalog: CatalogItem[] = products.map((p) => {
    const entry = stockMap.find((s) => s.productId === p.id)
    const currentStock = Number(entry?._sum.qtyChange ?? 0)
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

export async function invalidateCatalogCache(): Promise<void> {
  await redis.del('wa:catalog')
}

export function buildSystemPrompt(catalog: CatalogItem[]): string {
  const storeName = process.env['STORE_NAME'] ?? 'toko sembako'
  const storeLocation = process.env['STORE_LOCATION'] ?? ''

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
- OTHER: pesan tidak terkait belanja`
}

export async function askClaude(
  systemPrompt: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>,
  userMessage: string
): Promise<ClaudeResponse> {
  const modelName = process.env['GEMINI_MODEL'] ?? 'gemini-1.5-flash'
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: systemPrompt,
  })

  // Gemini pakai "model" bukan "assistant"
  const geminiHistory = history.slice(-18).map((h) => ({
    role: h.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: h.content }],
  }))

  const chat = model.startChat({ history: geminiHistory })
  const result = await chat.sendMessage(userMessage)
  const text = result.response.text()

  try {
    // Gemini kadang wrap JSON dalam ```json ... ```
    const clean = text.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim()
    const parsed = JSON.parse(clean)
    if (!parsed.intent || !parsed.message) throw new Error('Invalid response shape')
    return {
      intent: parsed.intent,
      items: Array.isArray(parsed.items) ? parsed.items : [],
      message: parsed.message,
    }
  } catch {
    return { intent: 'OTHER', items: [], message: text }
  }
}
