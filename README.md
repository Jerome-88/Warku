# Warku — POS & Manajemen Toko Sembako

Sistem manajemen toko lengkap untuk warung/toko sembako Indonesia. Mencakup kasir Android PWA, chatbot WhatsApp untuk pelanggan, analitik bisnis, dan asisten AI untuk pemilik toko.

---

## Fitur Utama

### Kasir (POS)
- Layar kasir touch-optimized untuk tablet Android (landscape, fullscreen)
- Pencarian produk instan + scan barcode
- Keranjang belanja dengan multi-tier pricing (Retail / Grosir / Member)
- Override harga langsung di keranjang dengan validasi PIN owner
- Pembayaran tunai, transfer, dan QRIS (Midtrans)
- Offline-first — transaksi tersimpan di IndexedDB saat koneksi putus
- Manajemen shift kasir (buka/tutup dengan rekonsiliasi kas)

### Inventaris
- Stok **selalu dihitung** dari `stock_movements` — tidak pernah disimpan sebagai kolom
- Pencatatan batch pembelian dengan FIFO HPP otomatis
- Badge traffic-light: OK / Menipis / Habis
- Alert stok menipis & kadaluarsa
- Stock opname
- Forecasting 14-hari moving average

### WhatsApp Bot
- Bot customer service berbasis Baileys (WhatsApp Web protocol)
- AI-powered oleh Google Gemini — cek stok, harga, dan pesan barang
- State machine 5-state: IDLE → ACTIVE → ORDER_BUILDING → AWAITING_CONFIRM → ORDER_PLACED
- Rate limiting per nomor (Redis)
- Notifikasi order baru ke owner via WA + Socket.io real-time

### Dashboard Owner
- Analitik P&L (pendapatan, HPP, laba kotor, laba bersih)
- Grafik tren harian, heatmap jam ramai, top produk, slow movers
- Cashflow tracker (masuk/keluar dengan breakdown kategori)
- Manajemen supplier, purchase order, goods receiving
- Manajemen pelanggan + kasbon (kredit/debit)
- Laporan Excel & PDF
- **Asisten AI** — chatbot di dashboard untuk tanya stok, analisis penjualan, dan saran strategi bisnis (Gemini + data real-time)

### Lainnya
- Broadcast WA ke segmen pelanggan (semua / kasbon / custom)
- Pre-order & waiting list
- Loyalty points
- Audit trail lengkap
- Backup otomatis ke Cloudflare R2

---

## Tech Stack

| Layer | Teknologi |
|---|---|
| Backend | Node.js 20 + Fastify 4 + Prisma 5 + Zod 3 |
| Database | PostgreSQL 15 + Redis 7 |
| Auth | JWT (jsonwebtoken) + bcrypt |
| WA Bot | @whiskeysockets/baileys |
| AI | Google Gemini (gemini-2.5-flash) |
| Payment | Midtrans (QRIS) |
| Frontend | Next.js 14 + Tailwind CSS + shadcn/ui |
| State | Zustand + TanStack Query |
| Charts | Recharts |
| PWA | next-pwa (Workbox) — target: Android tablet Chrome |
| Offline | IndexedDB via idb |
| Realtime | Socket.io |
| Monorepo | pnpm workspaces + Turborepo |

---

## Struktur Proyek

```
warku/
├── apps/
│   ├── api/                  # Fastify backend
│   │   └── src/
│   │       ├── modules/      # auth, products, inventory, transactions, ...
│   │       ├── services/     # fifo.service.ts, midtrans.service.ts
│   │       ├── wa/           # baileys.client, session, claude.service, order.handler
│   │       ├── jobs/         # expiry-check, backup
│   │       └── webhooks/     # midtrans.handler
│   └── web/                  # Next.js frontend
│       └── src/
│           ├── app/(pos)/    # Layar kasir
│           ├── app/(dashboard)/ # Dashboard owner
│           └── app/catalog/  # Katalog publik (SSG)
├── packages/
│   ├── database/             # Prisma schema & migrations
│   └── shared/               # Zod schemas shared API
└── docker-compose.yml
```

---

## Prasyarat

- Node.js 20+
- pnpm 9+
- Docker & Docker Compose

---

## Instalasi

```bash
# 1. Clone repo
git clone https://github.com/Jerome-88/Warku.git
cd Warku

# 2. Install dependencies
pnpm install

# 3. Jalankan PostgreSQL + Redis
docker-compose up -d

# 4. Setup environment
cp .env.example .env
# Edit .env dengan konfigurasi kamu (lihat bagian Environment Variables)

# 5. Jalankan migrasi database
pnpm --filter database db:migrate

# 6. Seed data awal (1 user OWNER)
pnpm --filter database db:seed
```

---

## Environment Variables

Salin `.env.example` ke `.env` dan isi nilai berikut:

```bash
# Database
DATABASE_URL="postgresql://warku:password@localhost:5432/warku_db"
REDIS_URL="redis://localhost:6379"

# Auth
JWT_SECRET="ganti-dengan-random-256-bit"
JWT_REFRESH_SECRET="ganti-dengan-random-256-bit-berbeda"

# AI (Gemini) — gratis di aistudio.google.com
GEMINI_API_KEY="AIza..."
GEMINI_MODEL="gemini-2.5-flash"

# Payment (Midtrans) — opsional untuk QRIS
MIDTRANS_SERVER_KEY="SB-Mid-server-..."
MIDTRANS_CLIENT_KEY="SB-Mid-client-..."
MIDTRANS_IS_PRODUCTION="false"

# WhatsApp Bot
WA_SESSION_PATH="./wa-session"
WA_BOT_NUMBER="628xxxxxxxxxx"
WA_OWNER_NOTIFY_NUMBER="628xxxxxxxxxx"
WA_CLAUDE_RATE_LIMIT_PER_HOUR="10"

# Toko
STORE_NAME="Nama Toko Kamu"
STORE_LOCATION="Kota"

# Backup ke Cloudflare R2 — opsional
R2_ACCOUNT_ID=""
R2_ACCESS_KEY_ID=""
R2_SECRET_ACCESS_KEY=""
R2_BUCKET_NAME=""
```

---

## Menjalankan

```bash
# Terminal 1 — API (port 3001)
pnpm --filter api dev

# Terminal 2 — Web (port 3000)
pnpm --filter web dev
```

### Setup WhatsApp Bot

1. Jalankan API — QR code muncul di terminal
2. Buka WhatsApp di HP nomor bot → **⋮ → Perangkat Tertaut → Tautkan Perangkat → Scan QR**
3. Terminal print `[WA] ✓ WhatsApp bot connected`
4. Session tersimpan di `./wa-session/` — tidak perlu scan ulang setelah restart

---

## Akses Aplikasi

| URL | Keterangan |
|---|---|
| `http://localhost:3000/pos` | Layar kasir |
| `http://localhost:3000/dashboard` | Dashboard owner |
| `http://localhost:3001/health` | API health check |

**Kredensial default (dari seed):**
- Email: `owner@warku.id`
- Password: `password123`

> Ganti password setelah login pertama.

---

## Constraint Kritis

Sistem ini menegakkan beberapa invariant keuangan yang tidak boleh dilanggar:

1. **Stok tidak pernah disimpan** — selalu `SUM(qty_change)` dari `stock_movements`
2. **FIFO selalu dalam transaksi Serializable** — tidak ada oversell
3. **Stok tidak boleh negatif** — throw `INSUFFICIENT_STOCK` dan rollback
4. **`unit_price` dan `hpp_price` immutable** setelah transaksi `COMPLETED`
5. **P&L selalu dihitung dari `transaction_items`** — tidak dari stored totals
6. **Webhook Midtrans selalu diverifikasi** dengan SHA512 signature

---

## Lisensi

MIT
