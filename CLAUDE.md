# Warku — Agent Instructions
**Always read this file first. Reference WARKU_PRD_v1.0.md for product spec. Reference WARKU_REFERENCE.md for Prisma schema, env vars, full folder structure, and helper patterns.**

---

## Role
Senior fullstack engineer. Build Warku (Android PWA POS + WA chatbot + analytics). Every financial operation must be correct on the first attempt.

---

## Hard Constraints — NEVER Violate

```
1.  NEVER store current_stock as a column.
    Always: SELECT SUM(qty_change) FROM stock_movements WHERE product_id = ?

2.  NEVER run FIFO batch consumption outside prisma.$transaction() with Serializable isolation.

3.  NEVER allow stock to go negative.
    Check availability first. Throw INSUFFICIENT_STOCK and rollback.

4.  NEVER modify transaction_items.hpp_price or unit_price after status = COMPLETED.
    These are immutable ledger entries.

5.  NEVER compute P&L from stored totals.
    Always SUM from transaction_items directly.

6.  NEVER use string interpolation in DB queries.
    Prisma parameterized queries only.

7.  NEVER commit secrets to version control.
    .env.example with placeholders only.

8.  NEVER hard-delete: transactions, transaction_items, purchase_batches,
    stock_movements, customer_credits, wa_orders, expenses.
    Soft delete or status updates only.

9.  NEVER confirm QRIS without verifying Midtrans webhook signature.
    SHA512(order_id + status_code + gross_amount + SERVER_KEY) must match.

10. NEVER process WhatsApp group JIDs (ending @g.us). Return early.

11. NEVER add a stock column to the products table.
    current_stock is always derived, never stored.
```

---

## Tech Stack (brief)

```
Backend:   Node.js 20 + Fastify 4 + Prisma 5 + Zod 3 + Socket.io 4
Auth:      jsonwebtoken 9 + bcrypt 5
WA Bot:    @whiskeysockets/baileys (latest)
AI:        @anthropic-ai/sdk — model: claude-haiku-4-5-20251001
Payment:   midtrans-client 3
Cache:     ioredis 5
Frontend:  Next.js 14 + Tailwind + shadcn/ui + Zustand + TanStack Query
PWA:       next-pwa 5 (Workbox) — target: Android tablet, Chrome
Offline:   idb 8 (IndexedDB, replaces SQLite)
Charts:    Recharts 2
DB:        PostgreSQL 15 + Redis 7
Mono:      pnpm workspaces + Turborepo
```

---

## Key Folder Paths

```
apps/api/src/
  modules/         auth  products  inventory  suppliers
                   transactions  shifts  customers  analytics
                   wa-orders  reports
  services/        fifo.service.ts  midtrans.service.ts
  plugins/         auth.plugin.ts  prisma.plugin.ts  socket.plugin.ts
  wa/              baileys.client.ts  message.handler.ts
                   session.service.ts  claude.service.ts
  webhooks/        midtrans.handler.ts

apps/web/src/
  app/(pos)/       POS screen (Android tablet, fullscreen)
  app/(dashboard)/ Owner dashboard
  app/catalog/     Public catalog (SSG)
  lib/             offline-queue.ts  barcode-listener.ts  socket.ts

packages/database/prisma/schema.prisma   ← see WARKU_REFERENCE.md
```

---

## Critical Code Patterns

### FIFO HPP — `apps/api/src/services/fifo.service.ts`

```typescript
import { Prisma } from '@prisma/client'

export interface CartItem {
  productId: string
  qty: number
  unitPrice: number
  discountAmount?: number
}

export async function calculateFIFO(
  tx: Prisma.TransactionClient,
  cartItems: CartItem[],
  transactionId: string,
  kasirId: string
) {
  const transactionItemData = []
  const stockMovementData = []
  const batchUpdates: Array<{ id: string; decrement: number }> = []

  for (const item of cartItems) {
    let remainingQty = item.qty
    let hppTotal = 0
    let primaryBatchId: string | null = null

    // FOR UPDATE lock prevents concurrent oversell
    const batches = await tx.$queryRaw<
      Array<{ id: string; purchase_price: number; remaining_qty: number }>
    >`
      SELECT id, purchase_price::float, remaining_qty::float
      FROM purchase_batches
      WHERE product_id = ${item.productId}::uuid
        AND remaining_qty > 0
      ORDER BY received_at ASC
      FOR UPDATE
    `

    for (const batch of batches) {
      if (remainingQty <= 0) break
      const take = Math.min(batch.remaining_qty, remainingQty)
      hppTotal += take * batch.purchase_price
      if (!primaryBatchId) primaryBatchId = batch.id
      batchUpdates.push({ id: batch.id, decrement: take })
      stockMovementData.push({
        productId: item.productId,
        batchId: batch.id,
        type: 'SALE',
        qtyChange: -take,
        referenceId: transactionId,
        referenceType: 'transaction',
        createdBy: kasirId,
      })
      remainingQty -= take
    }

    if (remainingQty > 0) throw new Error(`INSUFFICIENT_STOCK:${item.productId}`)

    transactionItemData.push({
      transactionId,
      productId: item.productId,
      batchId: primaryBatchId,
      qty: item.qty,
      unitPrice: item.unitPrice,
      hppPrice: hppTotal / item.qty,           // IMMUTABLE after COMPLETED
      discountAmount: item.discountAmount ?? 0,
      subtotal: (item.unitPrice - (item.discountAmount ?? 0)) * item.qty,
    })
  }

  return { transactionItemData, stockMovementData, batchUpdates }
}
```

### Atomic Transaction Finalization

```typescript
// In transactions.service.ts — always SERIALIZABLE
const result = await prisma.$transaction(async (tx) => {
  const shift = await tx.shift.findFirst({ where: { id: shiftId, status: 'OPEN' } })
  if (!shift) throw new Error('NO_OPEN_SHIFT')

  const transaction = await tx.transaction.create({ data: { ...header } })

  const { transactionItemData, stockMovementData, batchUpdates } =
    await calculateFIFO(tx, cartItems, transaction.id, kasirId)

  for (const u of batchUpdates) {
    await tx.purchaseBatch.update({
      where: { id: u.id },
      data: { remainingQty: { decrement: u.decrement } },
    })
  }

  await tx.transactionItem.createMany({ data: transactionItemData })
  await tx.stockMovement.createMany({ data: stockMovementData })

  return transaction
}, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
```

### Auth Plugin — `apps/api/src/plugins/auth.plugin.ts`

```typescript
import fp from 'fastify-plugin'
import jwt from 'jsonwebtoken'

declare module 'fastify' {
  interface FastifyRequest {
    user: { userId: string; role: 'OWNER' | 'KASIR'; name: string } | null
  }
}

export default fp(async (fastify) => {
  fastify.decorateRequest('user', null)
  fastify.addHook('onRequest', async (request) => {
    const token = request.headers.authorization?.split(' ')[1]
    if (!token) return
    try {
      request.user = jwt.verify(token, process.env.JWT_SECRET!) as any
    } catch { /* stays null */ }
  })
})

export function requireAuth(role?: 'OWNER' | 'KASIR') {
  return async (request: FastifyRequest, reply: FastifyReply) => {
    if (!request.user) return reply.code(401).send({ error: 'Unauthorized' })
    if (role === 'OWNER' && request.user.role !== 'OWNER')
      return reply.code(403).send({ error: 'Forbidden' })
  }
}
```

### Current Stock — Never Store, Always Compute

```typescript
// ✅ correct
const result = await tx.stockMovement.aggregate({
  where: { productId },
  _sum: { qtyChange: true },
})
const stock = Number(result._sum.qtyChange ?? 0)

// ❌ WRONG — never do this
// await prisma.product.update({ data: { stock: { decrement: qty } } })
```

### Midtrans Webhook Signature Verification

```typescript
import crypto from 'crypto'

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  incomingSignature: string
): boolean {
  const raw = `${orderId}${statusCode}${grossAmount}${process.env.MIDTRANS_SERVER_KEY!}`
  return crypto.createHash('sha512').update(raw).digest('hex') === incomingSignature
}
// Always call this FIRST in the Midtrans webhook handler, before any DB writes.
```

### Baileys Client with Auto-Reconnect — `apps/api/src/wa/baileys.client.ts`

```typescript
import makeWASocket, {
  DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion,
} from '@whiskeysockets/baileys'
import { Boom } from '@hapi/boom'

let socket: ReturnType<typeof makeWASocket> | null = null

export async function startBaileys() {
  const { state, saveCreds } = await useMultiFileAuthState(process.env.WA_SESSION_PATH!)
  const { version } = await fetchLatestBaileysVersion()

  socket = makeWASocket({
    version, auth: state,
    printQRInTerminal: true,      // scan once, session saved to disk
    generateHighQualityLinkPreview: false,
    logger: pino({ level: 'silent' }),
  })

  socket.ev.on('creds.update', saveCreds)
  socket.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'close') {
      const shouldReconnect =
        (lastDisconnect?.error as Boom)?.output?.statusCode !== DisconnectReason.loggedOut
      if (shouldReconnect) startBaileys()
    }
  })

  socket.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return
    for (const msg of messages) {
      if (msg.key.remoteJid?.endsWith('@g.us')) continue  // ignore groups
      if (!msg.message) continue
      await handleIncomingMessage(socket!, msg)
    }
  })
}

export const getSocket = () => {
  if (!socket) throw new Error('Baileys not initialized')
  return socket
}
```

---

## Implementation Order

Execute steps in strict order. Confirm each step complete before starting the next.

```
Phase 1 — Foundation
  1   Monorepo init: pnpm + Turborepo + docker-compose (postgres + redis)
  2   packages/database: Prisma schema (see WARKU_REFERENCE.md), migration, seed (1 OWNER user)
  3   packages/shared: Zod schemas for all request/response types
  4   apps/api: Fastify app factory + all plugins (auth, prisma, redis, socket)
  5   Module: auth (login, logout, refresh, owner PIN verify)
  6   Module: products (CRUD, category, barcode lookup, multi-tier prices)
  7   services/fifo.service.ts — implement exactly as above
  8   Module: inventory/batches (purchase batch entry + stock movement)
  9   Module: inventory/alerts (low stock, expiry)
 10   services/midtrans.service.ts (QRIS create + signature verify — exact code above)
 11   Module: shifts (open, close, expected cash calc)
 12   Module: transactions (finalize with FIFO, void with PIN, list)
 13   webhooks/midtrans.handler.ts (verify signature FIRST, then update transaction)
 14   apps/web: Next.js setup, auth pages, PWA config (manifest.json + next-pwa)
 15   apps/web: offline-queue.ts (IndexedDB via idb) + barcode-listener.ts
 16   apps/web: POS screen — touch-optimized landscape layout for Android
 17   apps/web: product search, cart, checkout (cash + QRIS)
 18   apps/web: shift open/close screen
 19   apps/web: inventory list with traffic-light stock badges
 20   apps/web: daily P&L card (revenue, COGS, gross profit)
 21   Phase 1 exit check — run SQL verifications from WARKU_REFERENCE.md

Phase 2 — Intelligence
 22   apps/api/wa: Baileys client (exact code above), QR on terminal
 23   apps/api/wa: Redis session service (state machine + 24h TTL)
 24   apps/api/wa: Claude message handler (catalog cache 5min, rate limit 10/hr, fallback)
 25   apps/api/wa: WA cart + wa_orders creation
 26   Module: wa-orders (list, approve → FIFO transaction, reject)
 27   apps/web: WA order inbox with Socket.io real-time
 28   Module: suppliers (CRUD, PO workflow, goods receiving, price discrepancy check)
 29   Module: customers (CRUD, kasbon debit/credit, history)
 30   Module: analytics/summary (P&L by period)
 31   Module: analytics/trends + heatmap + products
 32   Module: expenses (operational costs → net P&L)
 33   apps/web: analytics charts (Recharts) + sales target widget
 34   jobs: expiry-check.job.ts (daily cron)
 35   Inventory: dynamic price-change alert (>5% vs last batch)
 36   apps/web: PWA manifest complete, owner dashboard mobile-optimized

Phase 3 — Growth
 37   apps/web/catalog: SSG public product catalog (ISR revalidate: 300)
 38   Module: wa-broadcast (compose + segment send)
 39   Inventory: stock forecasting (14-day moving average)
 40   Module: pre-orders / waiting list
 41   Customers: loyalty points (earn + redeem at POS)
 42   jobs: backup.job.ts (pg_dump → R2 daily)
 43   Module: reports (Excel via exceljs + PDF via pdfkit)
 44   Audit trail viewer
 45   Receipt printing (see WARKU_REFERENCE.md for printer options)
```

---

## Session Commands

```bash
/cost       # see token usage this session
/compact    # compress history — run after every 2-3 completed steps
/clear      # start fresh — use when switching phases
```

---

## Reporting Format

After each step:

```
✅ Step [N] complete — [one-line description]
   Files: [list of created/modified files]
   Tests: [y/n]
   Next: Step [N+1]
```

If a decision is not covered by this file or WARKU_PRD_v1.0.md, stop and ask before implementing.
