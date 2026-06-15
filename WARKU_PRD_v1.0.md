# WARKU
## Sistem Operasional Toko Sembako Terintegrasi
**Product Requirements Document — v1.0**

---

## Document Information

| Field | Detail |
|---|---|
| Product Name | Warku |
| Tagline | Sistem operasional toko sembako yang cerdas |
| Version | 1.0.0 |
| Status | Draft — Active Development |
| Created | June 2026 |
| Author | Developer (Portfolio Project) |
| Reference Product | Kasir Pintar (kasirpintar.co.id) |
| Tech Stack | Node.js · Next.js · Electron · PostgreSQL · Redis · Baileys · Claude API · Midtrans |
| Deployment Target | Self-hosted VPS · Docker Compose · Cloudflare Tunnel |
| Target Store | Single-location Indonesian sembako retail store |

---

## 1. Executive Summary

Warku is a full-stack, self-hosted store management system built for small Indonesian sembako (grocery) stores transitioning from manual or basic POS tools to fully digitalized operations. The system consists of three interconnected layers sharing a single backend and database:

1. **Desktop POS Application** — an Electron-wrapped Next.js app for the cashier tablet, with offline capability
2. **WhatsApp Order Automation Chatbot** — Baileys-powered bot with Claude AI for natural language order handling
3. **Analytics Dashboard** — owner-facing management interface, accessible from any device

The defining feature of Warku versus reference products like Kasir Pintar is **financial precision**: every cost is tracked, every batch is assigned a FIFO purchase price, and every transaction records an immutable HPP (Harga Pokok Penjualan) at finalization time. The owner sees exact profit, not an estimate.

---

## 2. Problem Statement

The target store is an active sembako retail shop that currently uses Kasir Pintar for basic POS operations. The following pain points were validated through direct stakeholder interviews:

### P1 — No real P&L visibility
The owner cannot determine exact profitability per product or per period. Current belief: *"barang habis = untung"* (empty stock = profit) — with no HPP tracking, no margin per item, and no way to detect when the store is selling below cost.

### P2 — Inventory navigation is painful
Kasir Pintar shows a flat item list with no visual hierarchy. With 200+ products, the owner must manually hunt for low-stock items. There are no reorder point alerts, no visual stock health indicators, and no expiry tracking.

### P3 — Sales trends are invisible
No time-series charts, no peak-hour analysis, no slow-mover detection. The owner cannot determine which products to prioritize for restocking, what hours need additional staffing, or whether the business is growing month-over-month.

### P4 — No WhatsApp admin
The store receives customer orders and inquiries via WhatsApp but has no dedicated admin. Messages go unanswered during busy hours. There is no order tracking, no automated replies, and no integration between WhatsApp orders and the POS system.

### P5 — Fluctuating prices are unmanaged
Sembako commodities (minyak goreng, gula, beras, tepung) frequently change wholesale price per supply run. The system has no mechanism to track purchase price per batch, alert the owner when cost changes, or auto-suggest updated selling prices to protect margins.

### P6 — Returns are untracked
Both customer returns and supplier returns occur frequently but are not recorded systematically, creating inventory and financial discrepancies that compound over time.

---

## 3. Goals

### Product Goals
- Give the owner exact gross profit per day, per product, and per period — zero manual calculation
- Provide real-time stock health at a glance with traffic-light visualization
- Automate WhatsApp customer handling: inquiry → order → confirmation → notification, without a human admin
- Connect POS transactions, WA orders, inventory movements, and financial reports into one source of truth

### Technical Goals
- All components (POS, WA bot, dashboard) share a single PostgreSQL database and backend process
- Real-time data propagation via Socket.io — no polling, no refresh
- POS continues functioning during internet outage (Electron + SQLite local sync queue)
- Total operational cost under Rp 100.000/month for a single-store deployment
- Codebase is maintainable by a single developer and suitable for a portfolio showcase

### Non-Goals — Explicitly Out of Scope

The following will **not** be built in any phase of this product:

- Multi-store / franchise management
- PPOB — bill payments, mobile top-up, or utility payments
- E-commerce platform integration (Tokopedia, Shopee, Lazada)
- Accounting software integration (Jurnal, Accurate, Xero)
- Employee payroll and HR management
- Tax invoice / e-Faktur generation (EFIN compliance)
- iOS or Android native mobile app
- Customer-facing loyalty mobile app
- Marketplace or B2B supplier ordering platform
- BNPL or lending features beyond internal kasbon tracking

---

## 4. User Personas

### Persona 1 — Ibu Tante (Store Owner)
| Attribute | Detail |
|---|---|
| Role | Store owner; primary decision-maker and financial stakeholder |
| Tech literacy | Moderate — comfortable with smartphone, WhatsApp, Google Sheets; not a developer |
| Primary device | Android smartphone |
| Availability | Not always at the store; monitors business remotely |
| Key needs | Know exact daily profit, get notified when stock is critical, approve WA orders from phone, verify whether the business is growing |
| Pain points | Cannot trust verbal daily reports; manually checks stock by walking the aisles; has never seen a real P&L statement for the store |
| Warku interaction | Owner mobile dashboard (PWA), WA notification channel for alerts and order approvals |

### Persona 2 — Kasir (Cashier)
| Attribute | Detail |
|---|---|
| Role | Daily POS operator at the cashier counter |
| Tech literacy | Low to moderate — first POS system exposure may be Kasir Pintar or this app |
| Primary device | Dedicated Android tablet at counter |
| Availability | Present during all store operating hours |
| Key needs | Fast product search, correct change calculation, simple receipt printing, clear error messages |
| Pain points | Slow or complex POS creates a queue; unsure how to handle returns; afraid of making mistakes with pricing |
| Warku interaction | Electron POS app on tablet for all cashier functions; shift open/close; stock-in entry |

### Persona 3 — Pelanggan (Customer)
| Attribute | Detail |
|---|---|
| Role | Store buyer; interacts remotely via WhatsApp or visits in person |
| Tech literacy | Assumed comfortable with WhatsApp text messaging; no app installation required |
| Primary device | Any smartphone with WhatsApp installed |
| Key needs | Know if a product is available before traveling to the store; place orders remotely; receive confirmation quickly |
| Pain points | Nobody answers the store's WhatsApp; must call or physically visit to check stock; cannot place advance orders |
| Warku interaction | WhatsApp chatbot exclusively — the customer never interacts with the app directly |

---

## 5. System Architecture

### Components

| Component | Technology | Purpose |
|---|---|---|
| POS Desktop App | Next.js 14 + Electron | Cashier interface; offline-capable via SQLite |
| Owner Dashboard | Next.js 14 (PWA) | Mobile-first analytics, approvals, and alerts |
| Digital Catalog | Next.js 14 (SSG + ISR) | Public product listing; shareable link via WA |
| Backend API | Node.js + Fastify | REST API, business logic, Socket.io server |
| WA Chatbot Handler | Node.js + Baileys | WhatsApp message processing and order pipeline |
| AI Engine | Claude API (claude-haiku-4-5) | Natural language understanding for WA chatbot |
| Primary Database | PostgreSQL 15+ | Single source of truth for all data |
| Cache & Session Store | Redis 7+ | WA session state, API response cache, Socket.io adapter |
| Payment Gateway | Midtrans | Dynamic QRIS generation and webhook payment confirmation |
| Object Storage | Cloudflare R2 | Product images, receipt PDFs (10 GB free tier) |
| Deployment | Docker Compose + VPS | Single-server; Cloudflare Tunnel for HTTPS |

### Architecture Decisions

**Baileys over WhatsApp Business API:** Chosen for zero monthly cost at the target store's message volume (estimated 50–150 messages/day). The upgrade path to WATI or Official Cloud API is clearly defined in the codebase and requires no architectural changes — only the transport layer is swapped.

**Electron over pure web for POS:** The POS must survive internet outages without disrupting sales. Electron enables a local SQLite cache of products and an offline transaction queue that syncs to the server when connectivity is restored. Frontend code is shared between Electron and the web dashboard via the same Next.js app.

**Single backend process:** The Baileys WA handler runs within the same Node.js/Fastify process as the HTTP API server. This eliminates inter-service overhead, simplifies deployment, and is appropriate for a single-store, single-developer project. The Baileys instance emits internal events that the API layer consumes.

**Claude Haiku for chatbot AI:** Cost-optimized model for high-frequency, short-context message processing. Product catalog context is injected per request from a Redis-cached JSON payload (refreshed every 5 minutes). The model selection is configurable per environment — Sonnet may be used for complex queries via a feature flag.

**FIFO over average cost:** Sembako products frequently change purchase price per supply batch. FIFO accurately reflects the actual cost of each unit sold at the time of sale, making HPP calculations meaningful, defensible, and correct from a basic accounting perspective.

### Infrastructure Layout

```
VPS (IDCloudHost / Biznet Gio — 2 vCPU, 2 GB RAM)
│
├── Docker: warku-api       (Fastify + Baileys, port 3001 internal)
├── Docker: warku-web       (Next.js, serves POS + Dashboard + Catalog, port 3000 internal)
├── Docker: postgres        (PostgreSQL 15, port 5432 internal)
├── Docker: redis           (Redis 7, port 6379 internal)
└── Cloudflare Tunnel       (HTTPS entry point, routes to warku-web and warku-api)

External Services:
├── Midtrans              (Payment gateway, webhook → POST /api/v1/webhooks/midtrans)
├── Claude API            (Anthropic, called from warku-api)
└── Cloudflare R2         (Object storage, accessed via AWS SDK S3-compatible API)
```

---

## 6. Module Specifications

Each module specifies: **Scope**, **Features** (prioritized P0/P1/P2), **Business Rules**, and **Acceptance Criteria**.

Priority definitions:
- **P0** — Phase 1 launch blocker. Store cannot operate without this.
- **P1** — Phase 2. Adds intelligence and automation; differentiates from Kasir Pintar.
- **P2** — Phase 3. Growth and polish features.

---

### M01 — Authentication & Role-Based Access Control

**Scope:** User login, session management, and permission enforcement across all interfaces.

#### Roles

| Role | Permitted Actions |
|---|---|
| `OWNER` | Full system access: all modules, all reports, all settings, user management, owner PIN operations |
| `KASIR` | POS checkout, stock-in entry, view own shift report, view inventory levels. Cannot access financial reports, user management, or perform void/delete without owner PIN |

#### Features
- `P0` Email + password login with bcrypt (cost factor 12) password hashing
- `P0` JWT access token (15-minute expiry) + httpOnly refresh token cookie (30-day expiry)
- `P0` Refresh token rotation: each use invalidates the old token and issues a new one
- `P0` Role-based route guards enforced on all API endpoints and all frontend page routes
- `P0` Owner PIN: a separate 6-digit PIN stored hashed, required for void transaction, manual price override, and user deletion
- `P1` Activity log: every state-changing action is recorded with `user_id`, `action_type`, `resource_type`, `resource_id`, `timestamp`, `ip_address`

#### Business Rules
- A user with role `KASIR` accessing an owner-only endpoint receives HTTP 403 Forbidden
- JWT payload includes `{user_id, role, name}` — role is re-validated against the database on sensitive operations
- Refresh tokens are stored hashed in the `refresh_tokens` table; logout invalidates the token server-side

#### Acceptance Criteria
- Unauthenticated requests to any protected endpoint return HTTP 401
- `KASIR` role accessing `/analytics`, `/reports`, or `/settings` returns HTTP 403
- After logout, the refresh token cannot be reused

---

### M02 — Core POS / Kasir

**Scope:** The primary cashier transaction interface running on the dedicated tablet.

#### Features
- `P0` Product search: fuzzy search by name (minimum 2 characters), exact lookup by barcode scan (USB/Bluetooth barcode scanner via Electron IPC)
- `P0` Cart management: add item, update quantity (integer for unit items, decimal for weight-based), remove item, clear cart
- `P0` Pricing tier selection: default `RETAIL`; cashier can switch to `GROSIR` or `MEMBER` for a specific transaction; system auto-applies the correct `product_prices` row
- `P0` Item-level discount: percentage or fixed Rupiah amount per line item
- `P0` Cart-level discount: percentage or fixed Rupiah amount applied to total
- `P0` Payment methods:
  - **Cash** — cashier enters tendered amount; system calculates change
  - **QRIS** — calls Midtrans API to generate dynamic QR per transaction; displays QR on screen; payment confirmed via Midtrans webhook before finalizing
  - **Bank Transfer** — cashier manually confirms transfer before finalizing
- `P0` Transaction finalization: atomically decrements stock via FIFO batch logic, records transaction and all line items with locked HPP values, creates stock movement entries
- `P0` Receipt output: print to thermal printer via ESC/POS protocol (Electron IPC to `node-thermal-printer`); optional "Send to WA" button to forward formatted receipt to customer's WhatsApp number
- `P0` Void transaction: reverses transaction and restores stock; requires owner PIN; only permitted within the same shift the transaction was created
- `P1` Hold / resume: suspend active cart and start a new one; resume later in the same shift
- `P1` Customer returns: record full or partial item return against a previous transaction; reverse corresponding stock and financial records
- `P1` Kasbon / credit: mark transaction as `KASBON`; links to customer account; balance tracked in `customer_credits`
- `P2` Quick barcode label printing: generate and print a price label for any product directly from the POS screen

#### Business Rules
- Stock cannot go below zero. If cart item quantity exceeds `current_stock`, display a warning and cap at available quantity. Do not silently allow overselling.
- QRIS payment: if the Midtrans webhook confirming payment is not received within 5 minutes of QR generation, the transaction expires, the Midtrans order is cancelled, and the cashier must restart the payment step.
- `hpp_price` on each `transaction_items` row is calculated at finalization time using the FIFO algorithm and is **immutable** after the transaction reaches `COMPLETED` status.
- Void requires: (a) shift status = `OPEN`, (b) transaction was created in the current shift, (c) owner PIN validated.
- A transaction with status `COMPLETED` or `VOIDED` is append-only. No field may be edited retroactively.
- The cashier cannot manually type a unit price below the product's `hpp_price` for the current batch without owner PIN authorization.

#### Acceptance Criteria
- Cash checkout from empty cart to printed receipt completes in under 10 seconds
- QRIS QR code is rendered on screen within 3 seconds of initiating QRIS payment
- After transaction finalization, `current_stock` for each sold product decreases by the correct quantity
- Void exactly reverses stock: `remaining_qty` on affected batches returns to pre-sale values
- `transaction_items.hpp_price` matches the FIFO calculation: selling 5 units from batch A (3 units @ Rp 12.000) and batch B (2 units @ Rp 14.000) yields `hpp_price = (3×12000 + 2×14000)/5 = 12800`

---

### M03 — Inventory Management

**Scope:** Product catalog, stock levels, FIFO batch tracking, and stock movement audit.

#### Features
- `P0` Product CRUD: `name`, `barcode` (unique, nullable), `category_id`, `unit` (pcs / kg / liter / pak / karton / gram / ml), `description`, `image_url`, `min_stock`, `is_active`
- `P0` Multi-tier pricing per product: `RETAIL` price (always required), `GROSIR` price with `min_qty`, `MEMBER` price — all stored in `product_prices` table with `effective_from` timestamp for price history
- `P0` Purchase batch entry: manually add a stock-in event for a product with `purchase_price`, `quantity`, `expiry_date`, `supplier_id`, and optional `batch_number`; creates one `purchase_batches` record and one `stock_movements` record of type `PURCHASE`
- `P0` FIFO queue per product: all `purchase_batches` records for a product sorted by `received_at ASC`; the oldest batch with `remaining_qty > 0` is consumed first during sales
- `P0` Stock movement log: every change to stock (purchase, sale, void, return, opname, adjustment) is recorded as a `stock_movements` row — this is the source of truth; `current_stock` is always computed as `SUM(qty_change) WHERE product_id = ?`
- `P0` Low stock traffic light: product is flagged when `current_stock <= min_stock`. Indicators: 🟢 Normal, 🟡 Low (≤ min), 🔴 Empty (= 0). Displayed in POS search results and inventory dashboard
- `P0` Expiry alert: any `purchase_batches` row with `expiry_date <= CURRENT_DATE + 30` is flagged in the inventory dashboard
- `P1` Dynamic pricing alert: when a new batch is received with `purchase_price` differing from the most recent batch's `purchase_price` by more than 5%, push a notification to the owner: *"Harga beli [product_name] berubah dari Rp X → Rp Y. Update harga jual?"*
- `P1` Stock opname: enter physical count per product; system records discrepancy as a `stock_movements` entry of type `OPNAME` and adjusts batch `remaining_qty` accordingly
- `P1` Dead stock detection: products with zero sales in the last 30 days and `current_stock > 0` are flagged with a badge in the inventory view
- `P1` Bulk product import from Excel/CSV using the provided import template (columns: name, barcode, category, unit, retail_price, grosir_price, min_stock)
- `P2` Barcode generation: for products with no barcode, auto-assign a valid EAN-13 from the store's registered prefix range
- `P2` Stock forecasting: simple 14-day moving average of daily sales velocity; display estimated "Days until stockout" per product

#### Business Rules
- `current_stock` is **never stored** as a column. It is always computed: `SELECT SUM(qty_change) FROM stock_movements WHERE product_id = ?`. Caching this value in Redis with a 60-second TTL is permitted for performance.
- A product with `is_active = false` does not appear in POS search results but retains all historical records, batch data, and movements.
- `min_stock = 0` means the low-stock alert is disabled for that product. The traffic light will never turn yellow.
- Negative `current_stock` must be prevented at the application layer before any `stock_movements` insert.

#### Acceptance Criteria
- `GET /api/v1/products/:id/stock` returns the sum of all movements correctly
- After a purchase batch entry of quantity 20, `current_stock` increases by 20
- FIFO consumption is verifiable at the batch level: `purchase_batches.remaining_qty` decrements in strict chronological order
- Low stock badge appears on a product with `min_stock = 5` when `current_stock = 4`
- Expiry alert appears for a batch with `expiry_date` 15 days from today

---

### M04 — Purchase & Supplier Management

**Scope:** Supplier directory, purchase orders, goods receiving, and supplier return processing.

#### Features
- `P0` Supplier CRUD: `name`, `phone`, `address`, `payment_terms` (days), `notes`
- `P0` Purchase Order (PO) creation: header with `supplier_id`, `expected_delivery_date`, `notes`; line items with `product_id`, `expected_qty`, `expected_price`; status lifecycle: `DRAFT → SENT → PARTIAL → RECEIVED → CANCELLED`
- `P0` Goods receiving: for each PO line item, input `received_qty` and `actual_price`; system creates `purchase_batches` records and `stock_movements` of type `PURCHASE`; updates PO status to `RECEIVED` when all items are fully received, or `PARTIAL` if any item is under-received
- `P0` Price discrepancy detection: if `actual_price > expected_price × 1.10` (more than 10% over), block receiving and require explicit owner acknowledgment before proceeding
- `P1` Supplier return: record goods returned to supplier with `reason`, `qty`, `product_id`; decrements stock via a `stock_movements` entry of type `RETURN_OUT`; creates a `supplier_returns` record with optional `credit_note_number`
- `P1` Reorder suggestion: when a product's `current_stock` drops to `min_stock`, create a notification suggesting a PO to the product's `default_supplier_id`
- `P2` Supplier performance summary: average price variation per supplier, average delivery time, return rate

#### Business Rules
- A PO can only receive goods when its status is `SENT` or `PARTIAL`
- Goods receiving must successfully create all `purchase_batches` records before the PO status is updated — these two writes occur inside a single database transaction
- A cancelled PO cannot be reopened; a new PO must be created

---

### M05 — Financial Analytics (P&L Engine)

**Scope:** Profit & Loss reporting based on actual FIFO HPP, operational expenses, and transaction revenue.

#### Features
- `P0` Daily revenue card: `total_revenue`, `total_cogs`, `gross_profit`, `transaction_count` — refreshed in real-time via Socket.io on the owner dashboard
- `P0` Period P&L report: revenue, COGS, and gross profit for any selected date range (today / this week / this month / last month / custom)
- `P0` Revenue vs COGS chart: a dual-line time-series chart (daily data points) showing gross revenue and total cost of goods sold for the selected period
- `P0` Per-product profitability table: for each product sold in the period, display `units_sold`, `total_revenue`, `total_cogs`, `gross_profit`, `gross_margin_%`
- `P1` Operational expenses: CRUD for non-merchandise costs categorized as `ELECTRICITY`, `RENT`, `SALARY`, `PACKAGING`, `TRANSPORT`, `OTHER`; each expense has `amount`, `expense_date`, `description`, `receipt_url`
- `P1` Net P&L: `gross_profit - SUM(operational_expenses)` for the selected period
- `P1` Transaction HPP inspector: owner can open any transaction and see each line item's exact `unit_price` and `hpp_price` and the resulting margin
- `P2` Monthly P&L export to PDF and Excel
- `P2` Break-even calculator: given average fixed monthly expenses, compute required daily revenue to break even

#### Business Rules
- `hpp_price` values are locked at transaction finalization. Subsequent purchase price changes on new batches do not retroactively alter any historical transaction's recorded costs.
- When a transaction is voided, its revenue and COGS contributions are fully reversed in reports. The reversal is attributed to the same period the void occurred — not the original transaction date.
- Operational expenses are dated by `expense_date`, not `created_at`, to allow backdated corrections.
- Gross margin percentage is calculated as: `(gross_profit / total_revenue) × 100`. Division by zero (no revenue) returns `null`, displayed as `—`.

#### Acceptance Criteria
- Gross profit for a period equals `SUM(unit_price × qty) - SUM(hpp_price × qty)` across all non-voided `transaction_items` in that period
- Changing a product's selling price after a completed transaction does not alter that transaction's recorded `unit_price`
- Voiding a transaction decreases the period's total revenue and total COGS by the exact amounts of that transaction

---

### M06 — Sales Analytics

**Scope:** Sales intelligence to identify patterns, best-selling products, slow movers, and peak operating hours.

#### Features
- `P0` Top 10 products by quantity sold and by revenue for the selected period
- `P0` Slow movers: products with sales velocity below the store average in the last 30 days, ranked by days-of-stock-remaining
- `P1` Hourly sales heatmap: a grid of hours 07:00–22:00 (x-axis) × days of week Mon–Sun (y-axis), colored by transaction count or revenue intensity; computed from `transactions.created_at`
- `P1` Revenue trend chart: daily data points for the selected period showing total revenue as a line chart; overlay with a 7-day moving average line
- `P1` Category performance: grouped by `product_categories`, showing revenue, COGS, gross profit, and unit count for each category
- `P1` Sales target: owner sets a `daily_target` and/or `monthly_target` in settings; dashboard displays a progress bar showing `current / target` with percentage and remaining amount
- `P2` Customer purchase frequency: for registered customers, average visit frequency and average basket size
- `P2` Price change impact: flag products where quantity sold decreased by more than 20% in the two weeks following the most recent price increase

---

### M07 — WhatsApp Chatbot

**Scope:** Automated customer-facing order and inquiry system via WhatsApp. Baileys handles transport; Claude API handles natural language understanding.

#### Chatbot Architecture

```
Customer WA Message
  → Baileys messageUpsert event
  → Redis session lookup (customer_phone → state + context)
  → Claude API call (system prompt + product catalog + conversation history)
  → Intent extraction from Claude response
  → Business logic handler (query DB, update WA cart, create wa_orders)
  → Baileys sendMessage reply
  → Redis session update
```

#### Session State Machine

```
IDLE
  → ACTIVE           on: any incoming message

ACTIVE
  → ORDER_BUILDING   on: user adds a product to WA cart
  → INQUIRY          on: user asks about stock or price (no cart action)

ORDER_BUILDING
  → AWAITING_CONFIRM on: user says "selesai" / "pesan" / "konfirmasi" / "itu aja"
  → ORDER_BUILDING   on: user adds more products

AWAITING_CONFIRM
  → ORDER_PLACED     on: user confirms ("iya", "jadi", "lanjut")
  → ORDER_BUILDING   on: user modifies cart

ORDER_PLACED
  → ORDER_APPROVED   on: owner approves from dashboard
  → ORDER_REJECTED   on: owner rejects from dashboard
  → ORDER_CANCELLED  on: customer sends "batal"

ORDER_APPROVED
  → COMPLETED        on: customer picks up / delivery confirmed

Any state
  → IDLE             on: TTL expiry (24 hours of inactivity)
  → CANCELLED        on: customer sends "batal" / "cancel"
```

#### Features
- `P0` Per-customer session state in Redis with 24-hour inactivity TTL
- `P0` Product availability query: customer asks in natural language (e.g., *"ada minyak goreng ga?"*); Claude extracts product name; system queries database and returns stock status and price
- `P0` WA cart: customer can add multiple products across multiple messages; cart state maintained in Redis session context
- `P0` Order confirmation: customer confirms WA cart; system creates a `wa_orders` record with status `PENDING_APPROVAL` and a snapshot of items and prices at that moment
- `P0` Owner notification: on new WA order creation, emit `wa_order:new` Socket.io event to all connected owner dashboard clients; also send a WhatsApp message to the owner's personal registered number
- `P0` Owner approval flow: owner approves or rejects from dashboard; bot sends result to customer; approved orders are converted to a finalized `transactions` record with stock decremented
- `P0` WA receipt: after POS transaction, cashier can tap "Send to WA"; bot formats and sends receipt as text to customer's phone number
- `P1` Broadcast messaging: owner composes a message and selects a recipient segment (all customers / customers who bought in last 30 days / specific category buyers); system sends via Baileys with 1-second delay between messages
- `P2` Pre-order / waiting list: when a product is out of stock, customer can register interest; bot sends a notification when a new batch of that product is received
- `P2` Delivery status updates: for delivery orders, bot sends status updates (`PREPARING → DISPATCHED → DELIVERED`) to customer when owner updates status from dashboard

#### System Prompt Template for Claude

```
You are the customer service assistant for {store_name}, a sembako grocery store.
Your job: help customers check stock availability, check prices, and place orders.

CURRENT PRODUCT CATALOG (updated every 5 minutes):
{product_catalog_json}
Format: [{id, name, unit, retail_price, current_stock, category}]

INSTRUCTIONS:
1. Only discuss products that appear in the catalog above.
2. If a product is not in the catalog, tell the customer it is not available.
3. If current_stock = 0, tell the customer the product is out of stock.
4. Always confirm the complete order summary with total before submitting.
5. Respond in natural conversational Indonesian (Bahasa Indonesia; gaul is acceptable).
6. Do not discuss anything unrelated to the store's products and orders.

RESPONSE FORMAT for actionable intents:
Return a JSON object: {"intent": "ADD_TO_CART|CONFIRM_ORDER|CHECK_STOCK|OTHER", 
  "items": [{"product_id": "...", "qty": N}], "message": "...your reply to customer..."}
For non-order messages, return: {"intent": "OTHER", "items": [], "message": "..."}
```

#### Business Rules
- WA orders are separate records from POS transactions until an owner explicitly approves and the system converts them. Approving a WA order creates a `transactions` record and decrements stock atomically.
- Claude API failures must degrade gracefully: if the API call fails or times out (>5 seconds), respond with a polite fallback menu: *"Maaf, asisten sedang sibuk. Ketik: 1 = cek stok, 2 = cek harga, 3 = pesan"*
- Rate limit: maximum 10 Claude API calls per `customer_phone` per hour. If exceeded, respond with: *"Terlalu banyak pertanyaan. Coba lagi dalam beberapa menit ya."*
- Messages sent to group chats (identified by `@g.us` JID suffix) are silently ignored
- The bot number must be a dedicated SIM card. It cannot be the same number as the owner's or cashier's personal WhatsApp

---

### M08 — Customer Management

**Scope:** Customer profiles, kasbon (credit) tracking, purchase history, and basic loyalty.

#### Features
- `P0` Customer CRUD: `name`, `phone` (WA-linked, unique), `address`, `customer_type` (RETAIL / GROSIR / MEMBER), `notes`
- `P0` Kasbon tracking: record credit (`DEBIT` type — beli dulu bayar nanti) and payments (`CREDIT` type — pelunasan) in `customer_credits`; display outstanding balance per customer
- `P0` Transaction history per customer: list all transactions linked to a `customer_id`
- `P1` Kasbon reminder: if a customer's outstanding balance is > Rp 0 and the oldest unpaid `DEBIT` entry is more than 7 days old, push a WA reminder message from the bot to the customer's phone number
- `P1` Loyalty points: earn 1 point per Rp 1.000 spent on `RETAIL`-priced transactions; redeem 100 points = Rp 1.000 discount applied at POS; point balance shown on receipt
- `P2` Customer segmentation: automatically tag customers as `VIP` (> Rp 5.000.000 spend in last 30 days), `REGULAR`, or `AT_RISK` (no purchase in last 30 days); displayed as a badge on the customer profile

#### Business Rules
- A customer with outstanding kasbon balance > Rp 500.000 is flagged with a warning on the POS screen when their profile is selected during checkout
- Loyalty points cannot be applied to transactions paid with `KASBON`
- Deleting a customer is a soft delete (`is_active = false`); all historical transactions and kasbon records are preserved

---

### M09 — Shift Management

**Scope:** Daily cashier shift lifecycle from open to close, with cash reconciliation and per-shift reporting.

#### Features
- `P0` Open shift: kasir inputs `opening_cash` (physical cash in drawer); system records `shift_start_time`, `kasir_id`, status = `OPEN`
- `P0` Close shift: kasir inputs `closing_cash_counted` (physical count); system calculates `expected_cash = opening_cash + sum(cash_sales in this shift) - sum(cash_voids in this shift)`; records `discrepancy = closing_cash_counted - expected_cash`; sets status = `CLOSED`
- `P0` Shift report: on close, generate a shift summary showing: total transactions, revenue by payment method (cash/QRIS/transfer/kasbon), total discounts, total voids, opening cash, expected cash, actual cash counted, discrepancy
- `P0` One active shift per terminal at any time: if a shift is already open, a new open-shift request is rejected
- `P1` Multi-cashier shifts: each shift is linked to a `user_id`; different kasir users can own different shifts on the same device sequentially

#### Business Rules
- `POST /api/v1/transactions` is rejected with HTTP 409 if there is no currently open shift on the requesting terminal
- Void transaction is rejected if the transaction's `shift_id` does not match the currently open shift's `id`
- A shift cannot be closed while any transaction in that shift has status `HELD` (pending hold)
- `discrepancy` is informational only — it does not block closing the shift

---

### M10 — Owner Mobile Dashboard

**Scope:** Mobile-optimized (PWA) interface for the store owner to monitor the business in real-time and take action remotely.

#### Features
- `P0` Live today summary card: `today_revenue`, `today_transactions`, `today_gross_profit` — updated in real-time via Socket.io `shift:transaction` events without page refresh
- `P0` WA order inbox: sorted list of `wa_orders` with `PENDING_APPROVAL` status showing customer phone, items count, total, and timestamp; one-tap **Approve** / **Reject** action with optional rejection reason
- `P0` Critical alerts panel: low-stock items (red badge) and expiry alerts (< 7 days remaining); tapping an alert navigates to the relevant product in the inventory view
- `P1` 7-day revenue sparkline: a compact line chart of the last 7 days' daily revenue
- `P1` Top 5 products today: quick list of best-selling products since midnight
- `P1` Push notifications: Web Push API notification (if PWA is installed) and/or WhatsApp message to owner's personal number for: new WA order, stock going critical (below min_stock), transaction above Rp 500.000 (configurable threshold)
- `P2` Full analytics and report access adapted for mobile screen sizes

---

### M11 — Digital Product Catalog (Website)

**Scope:** Publicly accessible, statically generated product catalog that the store owner can share with customers as a link.

#### Features
- `P0` Product grid showing: `name`, `image`, `retail_price`, stock status badge (`Tersedia` / `Stok Terbatas` / `Habis`)
- `P0` Category filter tabs
- `P0` "Pesan via WA" CTA button: links to `https://wa.me/{bot_number}?text=Halo%2C+mau+pesan...` to initiate a WA conversation with the bot
- `P1` Store information section: name, address, operating hours, Google Maps embed link, phone number
- `P1` Product name search (client-side filtering of pre-rendered product list)
- `P2` SEO meta tags per product category and per page; `sitemap.xml` for Google indexing

**Build strategy:** Next.js SSG with ISR — pages are statically generated at build time and incrementally regenerated every 300 seconds (5 minutes) to reflect product price and stock changes. This serves zero-load requests from the VPS while keeping data reasonably fresh.

---

## 7. Data Model

### Key Entities and Fields

```sql
-- Users
users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('OWNER', 'KASIR')),
  owner_pin_hash TEXT,          -- OWNER role only; bcrypt hash of 6-digit PIN
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- Product catalog
product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  barcode TEXT UNIQUE,
  category_id UUID REFERENCES product_categories(id),
  unit TEXT NOT NULL CHECK (unit IN ('pcs','kg','liter','pak','karton','gram','ml')),
  description TEXT,
  image_url TEXT,
  min_stock DECIMAL(10,3) DEFAULT 0,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
)

product_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  tier TEXT NOT NULL CHECK (tier IN ('RETAIL','GROSIR','MEMBER')),
  min_qty DECIMAL(10,3) NOT NULL DEFAULT 1,
  price DECIMAL(15,2) NOT NULL,
  is_active BOOLEAN DEFAULT true,
  effective_from TIMESTAMPTZ DEFAULT NOW()
)

-- Supplier and purchasing
suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  payment_terms INTEGER DEFAULT 0,   -- days net
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES suppliers(id),
  po_number TEXT UNIQUE NOT NULL,    -- auto-generated: PO-YYYYMMDD-NNNN
  status TEXT NOT NULL DEFAULT 'DRAFT'
    CHECK (status IN ('DRAFT','SENT','PARTIAL','RECEIVED','CANCELLED')),
  expected_delivery DATE,
  notes TEXT,
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
)

purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id UUID NOT NULL REFERENCES purchase_orders(id),
  product_id UUID NOT NULL REFERENCES products(id),
  expected_qty DECIMAL(10,3) NOT NULL,
  expected_price DECIMAL(15,2) NOT NULL,
  received_qty DECIMAL(10,3) DEFAULT 0,
  actual_price DECIMAL(15,2)
)

-- FIFO inventory batches
purchase_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  po_item_id UUID REFERENCES purchase_order_items(id),  -- NULL for manual entry
  purchase_price DECIMAL(15,2) NOT NULL,
  quantity DECIMAL(10,3) NOT NULL,
  remaining_qty DECIMAL(10,3) NOT NULL,                 -- decremented as units are sold
  expiry_date DATE,
  batch_number TEXT,
  supplier_id UUID REFERENCES suppliers(id),
  received_at TIMESTAMPTZ DEFAULT NOW()
)

-- Stock movements (source of truth for current_stock)
stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES products(id),
  batch_id UUID REFERENCES purchase_batches(id),
  type TEXT NOT NULL CHECK (type IN (
    'PURCHASE','SALE','VOID_REVERSAL','RETURN_IN','RETURN_OUT','OPNAME','ADJUSTMENT'
  )),
  qty_change DECIMAL(10,3) NOT NULL,  -- positive = stock increase, negative = decrease
  reference_id UUID,                  -- FK to relevant record (transaction, po, return, etc.)
  reference_type TEXT,
  notes TEXT,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- Shifts
shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kasir_id UUID NOT NULL REFERENCES users(id),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  opening_cash DECIMAL(15,2) NOT NULL,
  closing_cash_counted DECIMAL(15,2),
  expected_cash DECIMAL(15,2),
  discrepancy DECIMAL(15,2),
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ
)

-- POS Transactions
transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID NOT NULL REFERENCES shifts(id),
  kasir_id UUID NOT NULL REFERENCES users(id),
  customer_id UUID REFERENCES customers(id),
  wa_order_id UUID REFERENCES wa_orders(id),    -- NULL if walk-in transaction
  status TEXT NOT NULL DEFAULT 'COMPLETED'
    CHECK (status IN ('COMPLETED','VOIDED','HELD')),
  pricing_tier TEXT NOT NULL DEFAULT 'RETAIL'
    CHECK (pricing_tier IN ('RETAIL','GROSIR','MEMBER')),
  subtotal DECIMAL(15,2) NOT NULL,
  discount_amount DECIMAL(15,2) DEFAULT 0,
  total DECIMAL(15,2) NOT NULL,
  payment_method TEXT NOT NULL
    CHECK (payment_method IN ('CASH','QRIS','TRANSFER','KASBON')),
  cash_tendered DECIMAL(15,2),
  change_amount DECIMAL(15,2),
  midtrans_order_id TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  voided_at TIMESTAMPTZ,
  voided_by UUID REFERENCES users(id)
)

transaction_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  transaction_id UUID NOT NULL REFERENCES transactions(id),
  product_id UUID NOT NULL REFERENCES products(id),
  batch_id UUID REFERENCES purchase_batches(id),
  qty DECIMAL(10,3) NOT NULL,
  unit_price DECIMAL(15,2) NOT NULL,       -- selling price at time of sale (immutable)
  hpp_price DECIMAL(15,2) NOT NULL,        -- FIFO cost at time of sale (immutable)
  discount_amount DECIMAL(15,2) DEFAULT 0,
  subtotal DECIMAL(15,2) NOT NULL          -- (unit_price - discount) × qty
)

-- Customer management
customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  phone TEXT UNIQUE,                        -- WhatsApp number; links to WA sessions
  address TEXT,
  customer_type TEXT NOT NULL DEFAULT 'RETAIL'
    CHECK (customer_type IN ('RETAIL','GROSIR','MEMBER')),
  loyalty_points INTEGER DEFAULT 0,
  notes TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

customer_credits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES customers(id),
  transaction_id UUID REFERENCES transactions(id),
  type TEXT NOT NULL CHECK (type IN ('DEBIT','CREDIT')),
  amount DECIMAL(15,2) NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- WhatsApp orders
wa_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_phone TEXT NOT NULL,
  customer_id UUID REFERENCES customers(id),
  status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN (
    'PENDING_APPROVAL','APPROVED','REJECTED','COMPLETED','CANCELLED'
  )),
  items_snapshot JSONB NOT NULL,      -- [{product_id, name, qty, unit, unit_price, subtotal}]
  total DECIMAL(15,2) NOT NULL,
  notes TEXT,
  rejected_reason TEXT,
  approved_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
)

-- Operational expenses (for net P&L)
expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category TEXT NOT NULL CHECK (category IN (
    'ELECTRICITY','RENT','SALARY','PACKAGING','TRANSPORT','OTHER'
  )),
  description TEXT NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  expense_date DATE NOT NULL,
  receipt_url TEXT,
  recorded_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- In-app notifications
notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN (
    'LOW_STOCK','EXPIRY','WA_ORDER','PRICE_CHANGE','SHIFT_DISCREPANCY'
  )),
  reference_id UUID,
  reference_type TEXT,
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT false,
  target_role TEXT NOT NULL CHECK (target_role IN ('OWNER','KASIR','ALL')),
  created_at TIMESTAMPTZ DEFAULT NOW()
)
```

---

## 8. API Architecture

All endpoints are prefixed with `/api/v1`. Authentication is via `Authorization: Bearer {access_token}` header. Role enforcement follows the RBAC rules in M01.

### Endpoint Groups

| Group | Prefix | Min Role |
|---|---|---|
| Auth | `/auth` | None (login) / Any (logout) |
| Products | `/products` | KASIR |
| Inventory | `/inventory` | KASIR |
| Suppliers & POs | `/suppliers` | KASIR (read) / OWNER (write) |
| Transactions | `/transactions` | KASIR |
| Shifts | `/shifts` | KASIR |
| Customers | `/customers` | KASIR |
| Analytics | `/analytics` | OWNER |
| WA Orders | `/wa-orders` | OWNER |
| WA Broadcast | `/wa-broadcast` | OWNER |
| Reports | `/reports` | OWNER |
| Notifications | `/notifications` | Any |
| Webhooks | `/webhooks` | None (verified by signature) |

### Key Endpoints

```
-- Auth
POST   /auth/login                         body: {email, password}
POST   /auth/logout
POST   /auth/refresh                       cookie: refresh_token

-- Products
GET    /products?q=&category=&low_stock=&page=&limit=
POST   /products
GET    /products/:id
PATCH  /products/:id
DELETE /products/:id                       soft delete (is_active = false)
GET    /products/:id/stock                 returns current_stock computed from movements
GET    /products/barcode/:barcode

-- Product prices
GET    /products/:id/prices
POST   /products/:id/prices
PATCH  /products/:id/prices/:price_id

-- Inventory
GET    /inventory/alerts                   low stock + expiry alerts
GET    /inventory/movements?product_id=&type=&from=&to=
POST   /inventory/batches                  body: {product_id, purchase_price, quantity, expiry_date, supplier_id}
POST   /inventory/opname                   body: [{product_id, physical_count}]

-- Suppliers & Purchase Orders
GET    /suppliers
POST   /suppliers
GET    /suppliers/:id
PATCH  /suppliers/:id
POST   /suppliers/:id/purchase-orders      body: {expected_delivery, items: [{product_id, expected_qty, expected_price}]}
GET    /purchase-orders
PATCH  /purchase-orders/:id/receive        body: {items: [{po_item_id, received_qty, actual_price}]}
PATCH  /purchase-orders/:id/cancel

-- Transactions (POS)
POST   /transactions                       finalize + decrement stock atomically
GET    /transactions/:id
POST   /transactions/:id/void              body: {owner_pin, reason}
POST   /transactions/:id/receipt/wa        send WA receipt to customer phone

-- Shifts
GET    /shifts/current                     returns open shift or null
POST   /shifts/open                        body: {opening_cash}
POST   /shifts/:id/close                   body: {closing_cash_counted}
GET    /shifts/:id/report

-- Customers
GET    /customers?q=
POST   /customers
GET    /customers/:id
PATCH  /customers/:id
GET    /customers/:id/transactions
GET    /customers/:id/kasbon
POST   /customers/:id/kasbon/payment       body: {amount, notes}

-- Analytics (OWNER only)
GET    /analytics/summary?from=&to=        returns: revenue, cogs, gross_profit, transaction_count
GET    /analytics/products?from=&to=       per-product profitability
GET    /analytics/heatmap?weeks=           hourly transaction heatmap data
GET    /analytics/trends?period=&from=&to= daily revenue time-series

-- WA Orders (OWNER only)
GET    /wa-orders?status=
GET    /wa-orders/:id
PATCH  /wa-orders/:id/approve              converts to transaction, decrements stock
PATCH  /wa-orders/:id/reject               body: {reason}

-- Notifications
GET    /notifications?is_read=
PATCH  /notifications/:id/read
PATCH  /notifications/read-all

-- Webhooks (no auth; verified by signature)
POST   /webhooks/midtrans                  Midtrans payment notification
```

### Socket.io Events (Server → Client)

| Event Name | Payload | Trigger |
|---|---|---|
| `wa_order:new` | `{order_id, customer_phone, total, items_count, created_at}` | New WA order submitted |
| `wa_order:updated` | `{order_id, status, updated_at}` | WA order status changes |
| `alert:low_stock` | `{product_id, product_name, current_stock, min_stock}` | Stock reaches min_stock |
| `alert:expiry` | `{product_id, product_name, batch_id, expiry_date, days_left}` | Batch within 7 days of expiry |
| `shift:transaction` | `{transaction_id, total, payment_method, cumulative_today}` | Any transaction finalized |
| `notification:new` | `{notification_id, type, message, target_role}` | Any new notification |

---

## 9. Critical Business Rules

### FIFO HPP Calculation Algorithm

Executed inside a `SERIALIZABLE` database transaction during `POST /transactions`:

```
FOR EACH item IN cart_items:
  remaining_to_allocate ← item.qty
  hpp_total ← 0

  batches ← SELECT id, purchase_price, remaining_qty
             FROM purchase_batches
             WHERE product_id = item.product_id
               AND remaining_qty > 0
             ORDER BY received_at ASC
             FOR UPDATE

  FOR EACH batch IN batches:
    take ← MIN(batch.remaining_qty, remaining_to_allocate)
    hpp_total ← hpp_total + (take × batch.purchase_price)
    UPDATE purchase_batches SET remaining_qty = remaining_qty - take WHERE id = batch.id
    CREATE stock_movements (type='SALE', product_id, batch_id=batch.id, qty_change=-take, ...)
    remaining_to_allocate ← remaining_to_allocate - take
    IF remaining_to_allocate = 0: BREAK

  IF remaining_to_allocate > 0:
    ROLLBACK — insufficient stock; return HTTP 409 Conflict

  SET transaction_item.hpp_price ← hpp_total / item.qty
  SET transaction_item.subtotal ← (item.unit_price - item.discount) × item.qty
```

### Pricing Tier Resolution

At checkout, for each cart item:

```
1. Get transaction.pricing_tier (e.g., 'GROSIR')
2. Query:
   SELECT price FROM product_prices
   WHERE product_id = ? AND tier = ? AND is_active = true AND min_qty <= item.qty
   ORDER BY min_qty DESC
   LIMIT 1
3. If no row found for tier, fall back to 'RETAIL' price
4. Apply as unit_price on transaction_item
```

### WA Order → POS Transaction Conversion

When owner calls `PATCH /wa-orders/:id/approve`:

```
BEGIN TRANSACTION (SERIALIZABLE)
1. Lock wa_order row: SELECT ... FOR UPDATE
2. Verify wa_order.status = 'PENDING_APPROVAL'
3. Create transactions record (wa_order_id = wa_order.id, payment_method = 'CASH' by default)
4. For each item in wa_orders.items_snapshot:
   a. Run FIFO HPP algorithm (same as POS checkout)
   b. Create transaction_items row with locked hpp_price
5. UPDATE wa_orders SET status = 'APPROVED', approved_by = owner_id
6. COMMIT
7. Emit Socket.io wa_order:updated event
8. Call Baileys to send WA confirmation message to customer_phone
```

If any step fails, ROLLBACK and return error to client.

---

## 10. Non-Functional Requirements

### Performance
| Operation | Target (p95) |
|---|---|
| POS product search (≤ 1000 products) | < 300ms |
| Transaction finalization (including FIFO) | < 500ms |
| Analytics dashboard load (90-day range) | < 2s |
| WA chatbot reply (including Claude API) | < 4s |
| Owner dashboard real-time update (Socket.io) | < 100ms after event |

### Offline Capability (Electron POS Only)
- A local SQLite database on the Electron app mirrors `products` and `product_prices`, synced every 5 minutes when online
- Offline transactions are stored in SQLite with a temporary UUID prefixed `local_`, a `synced = false` flag, and a `created_at` timestamp
- When connectivity is restored, the sync worker submits queued transactions to the API in chronological order
- Conflict resolution: if the server rejects a transaction (insufficient stock), it is flagged as `sync_failed` and shown to the kasir for manual resolution
- Baileys and QRIS payment are unavailable offline; only cash payments are accepted offline

### Security
- Passwords: `bcrypt` with cost factor 12 minimum
- JWT secrets: minimum 256-bit entropy; stored in environment variables, never in code or version control
- Owner PIN: `bcrypt` hashed; transmitted only over HTTPS; not included in any log
- All API inputs validated with `Zod` schemas before any database operation
- SQL injection: prevented exclusively by Prisma parameterized queries; no string interpolation in any query
- Rate limiting: 100 requests/minute per IP on all API endpoints; 10 Claude API calls/hour per `customer_phone`
- Midtrans webhook: signature verified by computing `SHA512(order_id + status_code + gross_amount + server_key)` and comparing to the `signature_key` header
- File uploads: only `image/jpeg`, `image/png`, and `image/webp` accepted; max 5 MB; stored to R2 only, never served from the VPS filesystem

### Data Integrity
- All financial operations (transaction finalization, FIFO batch update, stock movement insert) execute inside a single PostgreSQL transaction with `SERIALIZABLE` isolation
- No computed aggregate (current_stock, period P&L total) is ever stored as a column in the database — always computed from the source tables at query time
- Soft deletes only: `is_active = false` for products, customers. No hard deletes for transactions, batches, movements, or financial records
- All timestamps stored as `TIMESTAMPTZ` (UTC); converted to `Asia/Jakarta` (UTC+7) only at the display layer

### Backup and Recovery
- Automated PostgreSQL dump via `pg_dump` to Cloudflare R2 daily at 02:00 WIB
- Retention: 30 daily backups, 12 monthly backups
- Restore procedure documented in `RUNBOOK.md` and tested before production go-live
- RTO (Recovery Time Objective): < 4 hours for a full restore from backup

---

## 11. Development Phases

### Phase 1 — Foundation (Estimated 8–10 weeks)
Goal: Replace Kasir Pintar entirely with exact P&L visibility from day one.

| # | Deliverable | Priority |
|---|---|---|
| 1 | Monorepo setup, Docker Compose, CI/CD pipeline | P0 |
| 2 | Auth: login, JWT, RBAC, owner PIN | P0 |
| 3 | Product & category management with multi-tier pricing | P0 |
| 4 | Purchase batch entry + FIFO HPP engine | P0 |
| 5 | Core POS: checkout, cash, QRIS (Midtrans) | P0 |
| 6 | Thermal receipt printing via Electron IPC | P0 |
| 7 | Shift open/close with cash reconciliation | P0 |
| 8 | Inventory view with traffic-light stock indicators | P0 |
| 9 | Basic P&L dashboard: daily revenue, COGS, gross profit | P0 |
| 10 | Bulk product import from Excel template | P1 |

**Phase 1 exit criteria:** The store owner can fully replace Kasir Pintar with Warku for daily operations, with real-time inventory health indicators and exact per-period gross profit reporting.

---

### Phase 2 — Intelligence (Estimated 4–6 weeks)
Goal: Automate WA customer handling and surface business insights.

| # | Deliverable | Priority |
|---|---|---|
| 1 | Baileys WA bot with Claude AI (M07) | P1 |
| 2 | WA order approval dashboard + Socket.io notifications | P1 |
| 3 | Supplier management + full PO workflow | P1 |
| 4 | Customer management + kasbon tracking | P1 |
| 5 | Dynamic pricing alerts for fluctuating costs | P1 |
| 6 | Sales analytics: trends, heatmap, top/slow movers | P1 |
| 7 | Operational expenses module + net P&L | P1 |
| 8 | Owner mobile dashboard PWA with push notifications | P1 |
| 9 | Expiry date tracking and alerts | P1 |
| 10 | Sales target setting and progress tracking | P1 |

---

### Phase 3 — Growth (Estimated 3–4 weeks)
Goal: Customer-facing features, advanced tools, and portfolio polish.

| # | Deliverable | Priority |
|---|---|---|
| 1 | Digital product catalog website (SSG + ISR) | P2 |
| 2 | Loyalty points system | P2 |
| 3 | WA broadcast to customer segments | P2 |
| 4 | Stock forecasting (14-day moving average) | P2 |
| 5 | Pre-order / waiting list with WA notification | P2 |
| 6 | Delivery order status tracking | P2 |
| 7 | Full audit trail with activity log viewer | P2 |
| 8 | Export reports to PDF and Excel | P2 |
| 9 | Barcode generation and label printing | P2 |

---

## 12. Glossary

| Term | Definition |
|---|---|
| HPP | Harga Pokok Penjualan — the cost of goods sold per unit; the purchase price paid to acquire each item sold |
| FIFO | First In First Out — inventory costing method that applies the oldest available batch's purchase price first when a unit is sold |
| Sembako | Sembilan Bahan Pokok — the nine essential food commodities in Indonesia (rice, sugar, cooking oil, etc.) |
| Kasbon | Informal short-term credit extended to a trusted customer; equivalent to "buy now, pay later" on a handshake basis |
| Stok Opname | Physical inventory count to reconcile actual stock on shelves against system records |
| PO | Purchase Order — a formal document sent to a supplier committing to purchase specified quantities at specified prices |
| QRIS | Quick Response Code Indonesian Standard — the national QR payment standard mandated by Bank Indonesia; accepted by all Indonesian e-wallets and mobile banking apps |
| Baileys | Open-source Node.js library (`@whiskeysockets/baileys`) implementing the WhatsApp multi-device web protocol |
| Grosir | Wholesale — purchase in bulk at lower per-unit price; used as a pricing tier in Warku |
| Reorder Point | The stock level at which a restock action should be initiated to prevent stockout |
| WA | WhatsApp — the primary communication channel for the chatbot module |
| RBAC | Role-Based Access Control — permission system based on user role (OWNER, KASIR) |
| SSG | Static Site Generation — HTML pages pre-rendered at build time, not on each request |
| ISR | Incremental Static Regeneration — Next.js feature to rebuild static pages on a time interval without full redeploy |
| TTL | Time To Live — the duration after which a cache entry or session record expires and is discarded |
| SERIALIZABLE | The strictest PostgreSQL transaction isolation level; prevents phantom reads and ensures financial operations are atomic |
| Soft Delete | Marking a record as inactive (`is_active = false`) rather than removing it from the database; preserves historical data |

---

*Warku PRD v1.0 — For internal development and AI agent reference only.*
*Last updated: June 2026*
