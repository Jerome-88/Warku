# WARKU — Reference File
**Load this file on-demand. Tell the agent: "baca WARKU_REFERENCE.md" saat butuh schema, env vars, helper patterns, atau verification SQL.**

---

## Full Environment Variables

```bash
DATABASE_URL="postgresql://warku:password@localhost:5432/warku_db"
REDIS_URL="redis://localhost:6379"
JWT_SECRET="replace-with-256-bit-random-string"
JWT_REFRESH_SECRET="replace-with-different-256-bit-random-string"
JWT_ACCESS_EXPIRES="15m"
JWT_REFRESH_EXPIRES="30d"
MIDTRANS_SERVER_KEY="SB-Mid-server-xxxx"
MIDTRANS_CLIENT_KEY="SB-Mid-client-xxxx"
MIDTRANS_IS_PRODUCTION="false"
ANTHROPIC_API_KEY="sk-ant-api03-xxxx"
ANTHROPIC_MODEL="claude-haiku-4-5-20251001"
R2_ACCOUNT_ID="xxxx"
R2_ACCESS_KEY_ID="xxxx"
R2_SECRET_ACCESS_KEY="xxxx"
R2_BUCKET_NAME="warku-assets"
R2_PUBLIC_URL="https://assets.yourdomain.com"
WA_BOT_NUMBER=""
WA_OWNER_NOTIFY_NUMBER=""
WA_SESSION_PATH="./wa-session"
WA_CLAUDE_RATE_LIMIT_PER_HOUR="10"
API_PORT="3001"
WEB_PORT="3000"
NODE_ENV="development"
STORE_NAME="Toko Sembako Ibu Tante"
STORE_LOCATION="Jakarta"
BACKUP_CRON="0 2 * * *"
BACKUP_RETENTION_DAYS="30"
```

---

## Full Monorepo Structure

```
warku/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── modules/
│   │   │   │   ├── auth/
│   │   │   │   ├── products/
│   │   │   │   ├── inventory/
│   │   │   │   ├── suppliers/
│   │   │   │   ├── transactions/
│   │   │   │   ├── shifts/
│   │   │   │   ├── customers/
│   │   │   │   ├── analytics/
│   │   │   │   ├── wa-orders/
│   │   │   │   └── reports/
│   │   │   ├── plugins/
│   │   │   │   ├── auth.plugin.ts
│   │   │   │   ├── prisma.plugin.ts
│   │   │   │   ├── redis.plugin.ts
│   │   │   │   └── socket.plugin.ts
│   │   │   ├── services/
│   │   │   │   ├── fifo.service.ts
│   │   │   │   ├── midtrans.service.ts
│   │   │   │   ├── storage.service.ts
│   │   │   │   └── notification.service.ts
│   │   │   ├── wa/
│   │   │   │   ├── baileys.client.ts
│   │   │   │   ├── message.handler.ts
│   │   │   │   ├── session.service.ts
│   │   │   │   ├── claude.service.ts
│   │   │   │   └── order.handler.ts
│   │   │   ├── webhooks/
│   │   │   │   └── midtrans.handler.ts
│   │   │   ├── jobs/
│   │   │   │   ├── expiry-check.job.ts
│   │   │   │   └── backup.job.ts
│   │   │   └── app.ts
│   │   └── package.json
│   │
│   └── web/
│       ├── public/
│       │   ├── manifest.json
│       │   └── icons/
│       ├── src/
│       │   ├── app/
│       │   │   ├── (pos)/
│       │   │   ├── (dashboard)/
│       │   │   └── catalog/
│       │   ├── components/
│       │   │   ├── pos/
│       │   │   ├── dashboard/
│       │   │   └── ui/
│       │   ├── lib/
│       │   │   ├── api.ts
│       │   │   ├── socket.ts
│       │   │   ├── offline-queue.ts
│       │   │   └── barcode-listener.ts
│       │   └── stores/
│       │       ├── cart.store.ts
│       │       └── shift.store.ts
│       ├── next.config.js
│       └── package.json
│
├── packages/
│   ├── database/
│   │   └── prisma/schema.prisma
│   └── shared/
│       └── src/types/
│
├── docker-compose.yml
├── turbo.json
├── pnpm-workspace.yaml
└── .env.example
```

---

## Full Prisma Schema

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

enum Role { OWNER KASIR }
enum Unit { pcs kg liter pak karton gram ml }
enum PricingTier { RETAIL GROSIR MEMBER }
enum POStatus { DRAFT SENT PARTIAL RECEIVED CANCELLED }
enum StockMovementType {
  PURCHASE SALE VOID_REVERSAL RETURN_IN RETURN_OUT OPNAME ADJUSTMENT
}
enum PaymentMethod { CASH QRIS TRANSFER KASBON }
enum TransactionStatus { COMPLETED VOIDED HELD }
enum WAOrderStatus { PENDING_APPROVAL APPROVED REJECTED COMPLETED CANCELLED }
enum ExpenseCategory { ELECTRICITY RENT SALARY PACKAGING TRANSPORT OTHER }
enum NotificationType { LOW_STOCK EXPIRY WA_ORDER PRICE_CHANGE SHIFT_DISCREPANCY }

model User {
  id           String   @id @default(uuid())
  name         String
  email        String   @unique
  passwordHash String   @map("password_hash")
  role         Role
  ownerPinHash String?  @map("owner_pin_hash")
  isActive     Boolean  @default(true) @map("is_active")
  createdAt    DateTime @default(now()) @map("created_at")
  shifts           Shift[]
  transactions     Transaction[]
  purchaseOrders   PurchaseOrder[]
  stockMovements   StockMovement[]
  expenses         Expense[]
  waOrderApprovals WAOrder[]    @relation("ApprovedBy")
  voidedTx         Transaction[] @relation("VoidedBy")
  activityLogs     ActivityLog[]
  @@map("users")
}

model ProductCategory {
  id        String    @id @default(uuid())
  name      String
  createdAt DateTime  @default(now()) @map("created_at")
  products  Product[]
  @@map("product_categories")
}

model Product {
  id          String   @id @default(uuid())
  name        String
  barcode     String?  @unique
  categoryId  String?  @map("category_id")
  unit        Unit
  description String?
  imageUrl    String?  @map("image_url")
  minStock    Decimal  @default(0) @map("min_stock") @db.Decimal(10, 3)
  isActive    Boolean  @default(true) @map("is_active")
  createdAt   DateTime @default(now()) @map("created_at")
  updatedAt   DateTime @updatedAt @map("updated_at")
  category         ProductCategory?  @relation(fields: [categoryId], references: [id])
  prices           ProductPrice[]
  batches          PurchaseBatch[]
  stockMovements   StockMovement[]
  transactionItems TransactionItem[]
  poItems          PurchaseOrderItem[]
  waitingList      PreOrderWaiting[]
  @@map("products")
}

model ProductPrice {
  id            String      @id @default(uuid())
  productId     String      @map("product_id")
  tier          PricingTier
  minQty        Decimal     @default(1) @map("min_qty") @db.Decimal(10, 3)
  price         Decimal     @db.Decimal(15, 2)
  isActive      Boolean     @default(true) @map("is_active")
  effectiveFrom DateTime    @default(now()) @map("effective_from")
  product Product @relation(fields: [productId], references: [id])
  @@map("product_prices")
}

model Supplier {
  id           String   @id @default(uuid())
  name         String
  phone        String?
  address      String?
  paymentTerms Int      @default(0) @map("payment_terms")
  notes        String?
  createdAt    DateTime @default(now()) @map("created_at")
  purchaseOrders PurchaseOrder[]
  batches        PurchaseBatch[]
  @@map("suppliers")
}

model PurchaseOrder {
  id               String   @id @default(uuid())
  supplierId       String   @map("supplier_id")
  poNumber         String   @unique @map("po_number")
  status           POStatus @default(DRAFT)
  expectedDelivery DateTime? @map("expected_delivery")
  notes            String?
  createdBy        String   @map("created_by")
  createdAt        DateTime @default(now()) @map("created_at")
  updatedAt        DateTime @updatedAt @map("updated_at")
  supplier Supplier            @relation(fields: [supplierId], references: [id])
  creator  User                @relation(fields: [createdBy], references: [id])
  items    PurchaseOrderItem[]
  @@map("purchase_orders")
}

model PurchaseOrderItem {
  id            String  @id @default(uuid())
  poId          String  @map("po_id")
  productId     String  @map("product_id")
  expectedQty   Decimal @map("expected_qty") @db.Decimal(10, 3)
  expectedPrice Decimal @map("expected_price") @db.Decimal(15, 2)
  receivedQty   Decimal @default(0) @map("received_qty") @db.Decimal(10, 3)
  actualPrice   Decimal? @map("actual_price") @db.Decimal(15, 2)
  po      PurchaseOrder @relation(fields: [poId], references: [id])
  product Product       @relation(fields: [productId], references: [id])
  batches PurchaseBatch[]
  @@map("purchase_order_items")
}

model PurchaseBatch {
  id            String   @id @default(uuid())
  productId     String   @map("product_id")
  poItemId      String?  @map("po_item_id")
  supplierId    String?  @map("supplier_id")
  purchasePrice Decimal  @map("purchase_price") @db.Decimal(15, 2)
  quantity      Decimal  @db.Decimal(10, 3)
  remainingQty  Decimal  @map("remaining_qty") @db.Decimal(10, 3)
  expiryDate    DateTime? @map("expiry_date") @db.Date
  batchNumber   String?  @map("batch_number")
  receivedAt    DateTime @default(now()) @map("received_at")
  product        Product            @relation(fields: [productId], references: [id])
  poItem         PurchaseOrderItem? @relation(fields: [poItemId], references: [id])
  supplier       Supplier?          @relation(fields: [supplierId], references: [id])
  stockMovements StockMovement[]
  transactionItems TransactionItem[]
  @@map("purchase_batches")
}

model StockMovement {
  id            String            @id @default(uuid())
  productId     String            @map("product_id")
  batchId       String?           @map("batch_id")
  type          StockMovementType
  qtyChange     Decimal           @map("qty_change") @db.Decimal(10, 3)
  referenceId   String?           @map("reference_id")
  referenceType String?           @map("reference_type")
  notes         String?
  createdBy     String?           @map("created_by")
  createdAt     DateTime          @default(now()) @map("created_at")
  product Product        @relation(fields: [productId], references: [id])
  batch   PurchaseBatch? @relation(fields: [batchId], references: [id])
  creator User?          @relation(fields: [createdBy], references: [id])
  @@map("stock_movements")
}

model Shift {
  id                 String    @id @default(uuid())
  kasirId            String    @map("kasir_id")
  status             String    @default("OPEN")
  openingCash        Decimal   @map("opening_cash") @db.Decimal(15, 2)
  closingCashCounted Decimal?  @map("closing_cash_counted") @db.Decimal(15, 2)
  expectedCash       Decimal?  @map("expected_cash") @db.Decimal(15, 2)
  discrepancy        Decimal?  @db.Decimal(15, 2)
  openedAt           DateTime  @default(now()) @map("opened_at")
  closedAt           DateTime? @map("closed_at")
  kasir        User          @relation(fields: [kasirId], references: [id])
  transactions Transaction[]
  @@map("shifts")
}

model Transaction {
  id             String            @id @default(uuid())
  shiftId        String            @map("shift_id")
  kasirId        String            @map("kasir_id")
  customerId     String?           @map("customer_id")
  waOrderId      String?           @map("wa_order_id")
  status         TransactionStatus @default(COMPLETED)
  pricingTier    PricingTier       @default(RETAIL) @map("pricing_tier")
  subtotal       Decimal           @db.Decimal(15, 2)
  discountAmount Decimal           @default(0) @map("discount_amount") @db.Decimal(15, 2)
  total          Decimal           @db.Decimal(15, 2)
  paymentMethod  PaymentMethod     @map("payment_method")
  cashTendered   Decimal?          @map("cash_tendered") @db.Decimal(15, 2)
  changeAmount   Decimal?          @map("change_amount") @db.Decimal(15, 2)
  midtransOrderId String?          @map("midtrans_order_id")
  notes          String?
  createdAt      DateTime          @default(now()) @map("created_at")
  voidedAt       DateTime?         @map("voided_at")
  voidedBy       String?           @map("voided_by")
  shift    Shift           @relation(fields: [shiftId], references: [id])
  kasir    User            @relation(fields: [kasirId], references: [id])
  customer Customer?       @relation(fields: [customerId], references: [id])
  waOrder  WAOrder?        @relation(fields: [waOrderId], references: [id])
  voider   User?           @relation("VoidedBy", fields: [voidedBy], references: [id])
  items    TransactionItem[]
  @@map("transactions")
}

model TransactionItem {
  id             String  @id @default(uuid())
  transactionId  String  @map("transaction_id")
  productId      String  @map("product_id")
  batchId        String? @map("batch_id")
  qty            Decimal @db.Decimal(10, 3)
  unitPrice      Decimal @map("unit_price") @db.Decimal(15, 2)
  hppPrice       Decimal @map("hpp_price") @db.Decimal(15, 2)
  discountAmount Decimal @default(0) @map("discount_amount") @db.Decimal(15, 2)
  subtotal       Decimal @db.Decimal(15, 2)
  transaction Transaction    @relation(fields: [transactionId], references: [id])
  product     Product        @relation(fields: [productId], references: [id])
  batch       PurchaseBatch? @relation(fields: [batchId], references: [id])
  @@map("transaction_items")
}

model Customer {
  id           String      @id @default(uuid())
  name         String
  phone        String?     @unique
  address      String?
  customerType PricingTier @default(RETAIL) @map("customer_type")
  loyaltyPoints Int        @default(0) @map("loyalty_points")
  notes        String?
  isActive     Boolean     @default(true) @map("is_active")
  createdAt    DateTime    @default(now()) @map("created_at")
  transactions Transaction[]
  credits      CustomerCredit[]
  waOrders     WAOrder[]
  @@map("customers")
}

model CustomerCredit {
  id            String   @id @default(uuid())
  customerId    String   @map("customer_id")
  transactionId String?  @map("transaction_id")
  type          String
  amount        Decimal  @db.Decimal(15, 2)
  notes         String?
  createdAt     DateTime @default(now()) @map("created_at")
  customer Customer @relation(fields: [customerId], references: [id])
  @@map("customer_credits")
}

model WAOrder {
  id             String        @id @default(uuid())
  customerPhone  String        @map("customer_phone")
  customerId     String?       @map("customer_id")
  status         WAOrderStatus @default(PENDING_APPROVAL)
  itemsSnapshot  Json          @map("items_snapshot")
  total          Decimal       @db.Decimal(15, 2)
  notes          String?
  rejectedReason String?       @map("rejected_reason")
  approvedBy     String?       @map("approved_by")
  createdAt      DateTime      @default(now()) @map("created_at")
  updatedAt      DateTime      @updatedAt @map("updated_at")
  customer     Customer?     @relation(fields: [customerId], references: [id])
  approver     User?         @relation("ApprovedBy", fields: [approvedBy], references: [id])
  transactions Transaction[]
  @@map("wa_orders")
}

model Expense {
  id          String          @id @default(uuid())
  category    ExpenseCategory
  description String
  amount      Decimal         @db.Decimal(15, 2)
  expenseDate DateTime        @map("expense_date") @db.Date
  receiptUrl  String?         @map("receipt_url")
  recordedBy  String          @map("recorded_by")
  createdAt   DateTime        @default(now()) @map("created_at")
  recorder User @relation(fields: [recordedBy], references: [id])
  @@map("expenses")
}

model Notification {
  id            String           @id @default(uuid())
  type          NotificationType
  referenceId   String?          @map("reference_id")
  referenceType String?          @map("reference_type")
  message       String
  isRead        Boolean          @default(false) @map("is_read")
  targetRole    String           @map("target_role")
  createdAt     DateTime         @default(now()) @map("created_at")
  @@map("notifications")
}

model PreOrderWaiting {
  id            String   @id @default(uuid())
  productId     String   @map("product_id")
  customerPhone String   @map("customer_phone")
  qty           Decimal  @db.Decimal(10, 3)
  notified      Boolean  @default(false)
  createdAt     DateTime @default(now()) @map("created_at")
  product Product @relation(fields: [productId], references: [id])
  @@map("pre_order_waiting")
}

model ActivityLog {
  id           String   @id @default(uuid())
  userId       String   @map("user_id")
  actionType   String   @map("action_type")
  resourceType String   @map("resource_type")
  resourceId   String?  @map("resource_id")
  ipAddress    String?  @map("ip_address")
  metadata     Json?
  createdAt    DateTime @default(now()) @map("created_at")
  user User @relation(fields: [userId], references: [id])
  @@map("activity_logs")
}
```

---

## Additional Code Patterns

### WA Message Handler with Claude

```typescript
// apps/api/src/wa/message.handler.ts
import Anthropic from '@anthropic-ai/sdk'

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY! })

export async function handleIncomingMessage(socket: WASocket, msg: WAMessage) {
  const jid = msg.key.remoteJid!
  const phone = jid.replace('@s.whatsapp.net', '')
  const text = msg.message?.conversation ?? msg.message?.extendedTextMessage?.text ?? ''
  if (!text.trim()) return

  // Rate limit
  const calls = await redis.incr(`wa:claude:${phone}:calls`)
  if (calls === 1) await redis.expire(`wa:claude:${phone}:calls`, 3600)
  if (calls > Number(process.env.WA_CLAUDE_RATE_LIMIT_PER_HOUR!)) {
    await socket.sendMessage(jid, { text: 'Terlalu banyak pertanyaan. Coba lagi nanti ya.' })
    return
  }

  const session = await getSessionState(phone)
  const catalog = await getCachedProductCatalog()   // Redis 5-min TTL

  try {
    const response = await anthropic.messages.create({
      model: process.env.ANTHROPIC_MODEL!,
      max_tokens: 500,
      system: buildSystemPrompt(catalog),
      messages: [...(session.history ?? []).slice(-18), { role: 'user', content: text }],
    })

    const responseText = response.content[0].type === 'text' ? response.content[0].text : ''
    let reply = responseText

    try {
      const parsed = JSON.parse(responseText)
      if (parsed.intent && parsed.message) {
        await processIntent(phone, parsed, session)
        reply = parsed.message
      }
    } catch { /* plain text reply */ }

    await socket.sendMessage(jid, { text: reply })
    await setSessionState(phone, {
      ...session,
      history: [
        ...(session.history ?? []).slice(-18),
        { role: 'user', content: text },
        { role: 'assistant', content: reply },
      ],
    })
  } catch {
    // Fallback when Claude is down
    await socket.sendMessage(jid, {
      text: 'Maaf, asisten sedang sibuk 🙏\nKetik:\n1 = Cek stok\n2 = Cek harga\n3 = Pesan',
    })
  }
}

function buildSystemPrompt(catalog: unknown[]) {
  return `You are the customer service assistant for ${process.env.STORE_NAME}.
Help customers check stock, check prices, and place orders.

CURRENT PRODUCT CATALOG:
${JSON.stringify(catalog)}

RULES:
1. Only discuss products in the catalog. If not found, say unavailable.
2. If current_stock = 0, say out of stock.
3. Always confirm order summary with total before submitting.
4. Respond in conversational Indonesian (gaul is fine).
5. Do not discuss anything unrelated to ordering.

OUTPUT FORMAT for order intents:
{"intent": "ADD_TO_CART|CONFIRM_ORDER|CHECK_STOCK|OTHER", "items": [{"product_id":"...","qty":N}], "message": "..."}
For non-order: {"intent": "OTHER", "items": [], "message": "..."}`
}
```

### Socket.io Event Emission

```typescript
// After transaction finalized:
getIO().to('owner-room').emit('shift:transaction', {
  transactionId: transaction.id,
  total: Number(transaction.total),
  paymentMethod: transaction.paymentMethod,
})

// After WA order created:
getIO().to('owner-room').emit('wa_order:new', {
  orderId: waOrder.id,
  customerPhone: waOrder.customerPhone,
  total: Number(waOrder.total),
  itemsCount: (waOrder.itemsSnapshot as any[]).length,
  createdAt: waOrder.createdAt,
})
```

### PWA Configuration

`apps/web/next.config.js`:
```javascript
const withPWA = require('next-pwa')({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development',
  runtimeCaching: [{
    urlPattern: /^https?:\/\/.*\/api\/v1\/products/,
    handler: 'StaleWhileRevalidate',
    options: { cacheName: 'products-cache', expiration: { maxAgeSeconds: 300 } },
  }],
})
module.exports = withPWA({})
```

`apps/web/public/manifest.json`:
```json
{
  "name": "Warku POS",
  "short_name": "Warku",
  "start_url": "/pos",
  "display": "standalone",
  "orientation": "landscape",
  "background_color": "#ffffff",
  "theme_color": "#000000",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

### Offline Queue (IndexedDB)

```typescript
// apps/web/src/lib/offline-queue.ts
import { openDB } from 'idb'

const getDB = () => openDB('warku', 1, {
  upgrade(db) {
    db.createObjectStore('offlineTransactions', { keyPath: 'localId' })
    const ps = db.createObjectStore('productCache', { keyPath: 'id' })
    ps.createIndex('by-barcode', 'barcode')
  },
})

export async function queueOfflineTransaction(payload: unknown) {
  const db = await getDB()
  const localId = `local_${Date.now()}_${Math.random().toString(36).slice(2)}`
  await db.put('offlineTransactions', { localId, payload, createdAt: new Date().toISOString(), synced: false })
  return localId
}

export async function syncOfflineQueue(syncFn: (p: unknown) => Promise<void>) {
  const db = await getDB()
  const pending = (await db.getAll('offlineTransactions')).filter(t => !t.synced)
  let synced = 0, failed = 0
  for (const tx of pending) {
    try {
      await syncFn(tx.payload)
      await db.put('offlineTransactions', { ...tx, synced: true })
      synced++
    } catch (err) {
      await db.put('offlineTransactions', { ...tx, syncError: String(err) })
      failed++
    }
  }
  return { synced, failed }
}
```

### Barcode Listener

```typescript
// apps/web/src/lib/barcode-listener.ts
export function attachBarcodeListener(onBarcode: (code: string) => void) {
  let buffer = '', lastKeyTime = 0
  const SCAN_INTERVAL_MS = 50

  function onKeyDown(e: KeyboardEvent) {
    const now = Date.now()
    if (e.key === 'Enter') {
      if (buffer.length >= 4) onBarcode(buffer)
      buffer = ''
      return
    }
    if (now - lastKeyTime > SCAN_INTERVAL_MS && buffer.length > 0) buffer = ''
    if (e.key.length === 1) buffer += e.key
    lastKeyTime = now
  }

  window.addEventListener('keydown', onKeyDown)
  return () => window.removeEventListener('keydown', onKeyDown)
}
```

---

## Verification SQL (Run After Phase 1)

```sql
-- 1. FIFO integrity: sell 5 units from batch A(3@12k) + batch B(2@14k) → hpp must be 12800
SELECT hpp_price FROM transaction_items WHERE transaction_id = '<test_id>';
-- Expected: 12800

SELECT remaining_qty FROM purchase_batches ORDER BY received_at;
-- Batch A: 0, Batch B: 2

-- 2. Stock integrity: always matches sum of movements
SELECT p.name, SUM(sm.qty_change) AS computed_stock
FROM products p JOIN stock_movements sm ON sm.product_id = p.id
GROUP BY p.id, p.name;

-- 3. Void integrity: SALE + VOID_REVERSAL must sum to 0
SELECT product_id,
  SUM(qty_change) FILTER (WHERE type = 'SALE') AS sold,
  SUM(qty_change) FILTER (WHERE type = 'VOID_REVERSAL') AS reversed
FROM stock_movements WHERE reference_id = '<voided_tx_id>'
GROUP BY product_id;
-- sold + reversed = 0

-- 4. P&L integrity: gross profit matches item-level calculation
SELECT SUM((unit_price - discount_amount - hpp_price) * qty) AS gross_profit
FROM transaction_items ti
JOIN transactions t ON t.id = ti.transaction_id
WHERE t.status = 'COMPLETED' AND t.created_at >= CURRENT_DATE;
```

---

## Common Failure Modes

| Mistake | Consequence | Prevention |
|---|---|---|
| Storing `current_stock` as a column | Stock desync after any fix | Always SUM from `stock_movements` |
| FIFO outside `$transaction()` | Concurrent oversell | Always SERIALIZABLE |
| No `FOR UPDATE` on batches | Race condition: two checkouts grab same batch | Raw SQL `FOR UPDATE` in tx |
| Midtrans webhook without sig check | Fake payment confirmations | Verify SHA512 first |
| Processing `@g.us` JIDs | Bot responds in groups | Early return check |
| HPP from selling price | Wrong P&L | HPP only from `purchase_batches.purchase_price` |
| Midtrans QRIS no expiry handling | Stuck pending transactions | 5-min expiry + cron cleanup |
| Baileys session in memory only | Session lost on restart | `useMultiFileAuthState` to disk |
| Claude API no fallback | Bot goes silent | try/catch + text menu fallback |
| Hard delete on financial records | Audit trail broken | Soft delete only |

---

## Receipt Printer Options (Phase 3, Step 45)

```
Option A — Bluetooth thermal printer
  → Web Bluetooth API in Chrome Android
  → Works without native wrapper
  → Printer must support ESC/POS over BT

Option B — WiFi/LAN thermal printer (recommended for store)
  → Backend API: POST /api/v1/receipts/print
  → node-thermal-printer on the API server
  → Printer connected to same WiFi as server
  → Most reliable for production

Option C — USB thermal printer
  → Requires wrapping PWA in Capacitor
  → Adds APK build complexity
  → Only if A and B are not viable
```

---

## Android Tablet Setup

```
Install:
  1. Open Chrome on tablet
  2. Navigate to http://<server-ip>:3000/pos
  3. Tap ⋮ menu → "Add to Home Screen"
  4. Opens fullscreen in landscape — acts like a native app

Kiosk mode (prevent accidental exit):
  Android Settings → Security → Screen Pinning → ON
  Then open Warku app → tap Overview → tap pin icon on app card
  To unpin: hold Back + Overview simultaneously
```
