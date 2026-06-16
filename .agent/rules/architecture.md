---
trigger: always_on
---

# Rule: Architecture

> Always-on constraints for how SellSnap is structured and how data flows. Follow on every change.

## Rendering strategy

- **Public product page (`/p/[slug]`)** is the highest-priority surface. It must be **server-rendered**, light, and fast — minimal client JS. This page directly drives the conversion KPI.
- **Dashboard** (`/dashboard/*`) is authenticated and can be more interactive (client components where needed).
- Prefer **React Server Components** and **server actions**. Only reach for client components when you need interactivity (forms, the Pay Now flow, file upload).

## Folder structure

```
/app
  /(auth)
    /login
    /signup
  /dashboard
    /products            # list + create
    /orders              # list + detail
    /profile
  /p/[slug]              # PUBLIC product page (SSR)
  /api
    /webhooks/flutterwave # POST: payment webhook (signature-verified)
/lib
  db.ts                  # Prisma client singleton
  flutterwave.ts         # init + verify helpers
  auth.ts                # session helpers
  email.ts               # transactional email
  validation/            # Zod schemas (shared)
/components              # shared UI (see design-system.md)
/prisma
  schema.prisma
  /migrations
```

## Data models (source of truth)

Use UUID ids, UTC timestamps. Map `camelCase` fields to `snake_case` columns.

**User:** id, name, email (unique), businessName, passwordHash, createdAt
**Product:** id, userId (FK→User), name, description, price (int, minor units/kobo), imageUrl, uniqueSlug (unique, indexed), createdAt
**Order:** id, productId (FK→Product), buyerEmail (optional), amount (int, minor units), status (`pending|paid|failed`), transactionReference (unique), createdAt
**Payment:** id, orderId (FK→Order), gatewayReference, status, paidAt

**Money rule:** store all amounts as integers in the **minor unit (kobo)**. Convert to major units (naira) only when calling Flutterwave (see flutterwave-integration skill). Never use floats for money.

## Payment & order flow (critical path)

1. Buyer taps **Pay Now** on `/p/[slug]`.
2. Server creates an `Order` with status `pending` and a unique `transactionReference` (this is the Flutterwave `tx_ref`).
3. Initialize a Flutterwave payment with that `tx_ref`; redirect buyer to the hosted checkout.
4. **Confirmation comes from two server-side sources**, never the client:
   - the **webhook** at `/api/webhooks/flutterwave` (signature-verified), and
   - a **verify call** to Flutterwave's transactions/verify endpoint.
5. On verified success: mark `Order` `paid`, create a `Payment` row, notify the seller (dashboard + email).
6. Email sending is **non-blocking** — never delay the buyer's response on a slow email.

## Idempotency & duplicates

- `Order.transactionReference` and `Payment.gatewayReference` are **unique at the DB level**.
- Webhooks can fire more than once — handlers must be **idempotent**. Check existing state before mutating; re-processing a paid order is a no-op.

## State & data fetching

- Server components fetch directly via Prisma. No client-side data layer for SSR pages.
- For dashboard interactivity, use server actions for mutations; keep client state minimal.

## Performance rules

- No heavy third-party scripts on `/p/[slug]`.
- Optimize and lazy-load product images; serve appropriately sized variants.
- Index `Product.uniqueSlug` and any column used in dashboard list queries.