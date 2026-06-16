# Skill: Flutterwave Integration (v4)

> Use this skill for ANY work touching payments: getting an access token, initializing a charge, verifying a transaction, or handling webhooks. SellSnap uses **Flutterwave v4** — the REST API at `https://f4bexperience.flutterwave.com` (prod) / `https://developersandbox-api.flutterwave.com` (sandbox).

## When to use

- Building the **Pay Now** flow on `/p/[slug]`
- Implementing the post-payment callback page (where Flutterwave redirects the buyer)
- Creating or editing the webhook handler
- Marking orders `paid` / `failed`
- Anything involving the charge `reference`, the `chg_xxx` id, or payment status

---

## v4 essentials — read before coding

Flutterwave **v4 is materially different from v3**. If the agent has any v3 patterns in its head (static secret keys, `tx_ref`, `verif-hash` equality, `/v3/payments`), forget them. Use the patterns below.

### Base URLs

| Environment | Base URL |
| --- | --- |
| Sandbox (test) | `https://developersandbox-api.flutterwave.com` |
| Production | `https://f4bexperience.flutterwave.com` |
| OAuth token (both envs) | `https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token` |

### Authentication — OAuth 2.0 (not static keys)

v4 uses OAuth 2.0 **client_credentials**. You exchange `client_id` + `client_secret` for an **access_token** valid for **10 minutes (600s)**, then use that token as the bearer.

- Token endpoint: `https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token`
- Grant type: `client_credentials`
- Body content-type: `application/x-www-form-urlencoded`
- Response includes `access_token`, `expires_in` (seconds)

**Implication:** you must cache and refresh the token. Without a cache, every request re-authenticates and you'll hit rate limits and added latency. Refresh at least **60 seconds before expiry**.

### Required headers on every API call

| Header | Value | When |
| --- | --- | --- |
| `Authorization` | `Bearer {access_token}` | always |
| `Content-Type` | `application/json` | always for JSON bodies |
| `X-Trace-Id` | unique per request (UUID) | always — used for support/debugging |
| `X-Idempotency-Key` | unique per logical operation | on POSTs that create resources (use `Order.transactionReference` for charges) |

### Money handling

- Flutterwave v4 amounts are in **major units** (e.g. `1500.25` NGN, `1234.56` USD).
- SellSnap stores money as **integer kobo**. Convert at the boundary: `amountMajor = stored_kobo / 100`.
- On verification, compare back: `tx.amount * 100 >= order.amount` (with a 1-cent tolerance for floating-point math, or convert to integers first).
- Never send kobo as the `amount` field.

### Status values (gotcha)

Flutterwave v4 uses **`succeeded`** — not `success`, not `successful`. The other states are `pending` and `failed`. Always compare against `"succeeded"` exactly.

### Environment variables

```
FLW_CLIENT_ID=your-v4-client-id
FLW_CLIENT_SECRET=your-v4-client-secret
FLW_SECRET_HASH=your-webhook-secret-hash       # set in dashboard webhook settings
FLW_BASE_URL=https://developersandbox-api.flutterwave.com   # or the prod URL
APP_URL=https://sellsnap.app                   # used to build the redirect URL
```

In the dashboard, if you only see *Public Key / Private Key / Encryption Key*, you're on v3 — click **"Switch to v4 live API keys"** to reveal client_id / client_secret.

---

## The SellSnap payment flow (Orchestrator charge)

SellSnap uses the **Orchestrator Charge** (`POST /orchestration/direct-charges`). It's the closest thing in v4 to a hosted checkout: one call sets up customer + payment method + charge, and returns a `next_action` (usually `redirect_url`) that takes the buyer to Flutterwave's payment UI.

### Step 1 — Initiate the charge

1. Create an `Order` with status `pending` and a unique `transactionReference`. This becomes Flutterwave's `reference`.
2. POST to `{FLW_BASE_URL}/orchestration/direct-charges`:

```ts
const token = await getFlutterwaveAccessToken();         // cached, auto-refreshing
const traceId = crypto.randomUUID();

const res = await fetch(`${process.env.FLW_BASE_URL}/orchestration/direct-charges`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'X-Trace-Id': traceId,
    'X-Idempotency-Key': order.transactionReference,     // safe to retry
  },
  body: JSON.stringify({
    amount: order.amount / 100,                          // kobo → naira
    currency: 'NGN',
    reference: order.transactionReference,
    redirect_url: `${process.env.APP_URL}/p/${slug}/confirm`,
    customer: {
      email: buyerEmail ?? 'guest@sellsnap.app',
      name: { first: 'SellSnap', last: 'Buyer' },        // minimal acceptable
    },
    payment_method: {
      type: 'opay',                                       // or 'card', 'mobile_money', 'ussd', etc.
    },
    meta: {
      orderId: order.id,
      productId: product.id,
      sellerId: product.userId,
    },
  }),
});

const json = await res.json();
if (json.status !== 'success') { /* surface a friendly error; DO NOT fulfill */ }

const charge = json.data;                                // { id: "chg_xxx", status, next_action, ... }
```

3. Persist `charge.id` somewhere on the order (e.g. `Order.gatewayChargeId`) so the webhook handler can resolve back if needed.
4. Handle the `next_action`:

```ts
switch (charge.next_action?.type) {
  case 'redirect_url':
    // Most common — buyer completes payment on Flutterwave's hosted page.
    return redirect(charge.next_action.redirect_url.url);
  case 'payment_instruction':
    // USSD / pay-with-bank-transfer — show instructions, then poll/await webhook.
    return showInstructions(charge.next_action.payment_instruction.note);
  case 'requires_pin':
  case 'requires_otp':
  case 'requires_additional_fields':
    // Card flow with extra steps. For v1, default the buyer to a redirect-based
    // method (opay, bank transfer) to avoid handling these in SellSnap's UI.
    throw new Error('Unsupported next_action for v1');
}
```

> For v1, default to a **redirect-based** payment method (e.g. `opay` or `pay_with_bank_transfer`). Handling PIN/OTP UI in SellSnap requires Flutterwave's field encryption, which is out of scope for the first build.

### Step 2 — Confirm the payment (the only source of truth)

Confirmation runs **server-side from two places**, both of which call the verify endpoint:
- the **webhook** (`./resources/webhook-handler.ts`), fired by Flutterwave after the charge resolves, and
- the **callback page** (`/p/[slug]/confirm`), where the buyer returns from `redirect_url`.

Both flows verify and fulfill idempotently — whichever lands first wins, the other becomes a no-op.

**Always verify** before trusting anything:

```ts
const token = await getFlutterwaveAccessToken();
const res = await fetch(`${process.env.FLW_BASE_URL}/charges/${chargeId}`, {
  headers: {
    Authorization: `Bearer ${token}`,
    'X-Trace-Id': crypto.randomUUID(),
  },
});
const json = await res.json();
const tx = json.data;

const ok =
  json.status === 'success' &&
  tx?.status === 'succeeded' &&                          // NOT "successful"
  tx?.reference === order.transactionReference &&
  tx?.currency === 'NGN' &&
  typeof tx?.amount === 'number' &&
  Math.round(tx.amount * 100) >= order.amount;           // compare in kobo

if (!ok) { /* mark failed; do NOT fulfill */ }
```

### Step 3 — On verified success (idempotent)

- If the order is already `paid`, **stop** (no-op) — webhook + callback may both fire.
- Otherwise, in one DB transaction:
  - Set `Order.status = 'paid'`.
  - Create `Payment { gatewayReference: tx.id, status: tx.status, paidAt: new Date(tx.created_datetime ?? Date.now()) }`.
- After the DB transaction, notify the seller (dashboard + non-blocking email).

---

## Webhooks

- **Endpoint:** `POST /api/webhooks/flutterwave`. Configure this URL in the Flutterwave dashboard (Settings → Webhooks) and set the **secret hash** there too (store the same value as `FLW_SECRET_HASH`).
- **Signature:** every webhook carries a `flutterwave-signature` header. Its value is the **HMAC-SHA256** of the **raw request body** signed with `FLW_SECRET_HASH`, encoded as **base64**. Reject with `401` if it doesn't match.
- **CRITICAL — use the raw body.** Compute the signature over the *exact* bytes Flutterwave sent. In Next.js App Router that means `await req.text()` (NOT `await req.json()` and re-stringify — key order will differ and the hash will fail).
- **Event of interest:** `charge.completed`. The `data.status` inside will be `succeeded` or `failed`. Acknowledge other events with `200` so they aren't retried.
- **Timeout:** Flutterwave times out a webhook after **60 seconds** and treats anything other than `200` as a failure. With retries on, they'll retry **3 times at 30-minute intervals**. Respond fast; defer heavy work.
- **Re-verify, then fulfill** using the same logic as the callback. Webhooks can be retried; handlers must be idempotent.
- Reference implementation: `./resources/webhook-handler.ts`.

### Signature verification (snippet)

```ts
import crypto from 'node:crypto';

const rawBody = await req.text();
const signature = req.headers.get('flutterwave-signature');
const expected = crypto
  .createHmac('sha256', process.env.FLW_SECRET_HASH!)
  .update(rawBody)
  .digest('base64');                                     // base64, not hex

if (!signature || signature !== expected) {
  return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
}

const event = JSON.parse(rawBody);                       // safe to parse AFTER verifying
```

---

## Access token helper (must exist)

The agent must build a small helper in `/lib/flutterwave.ts` with:

- `getFlutterwaveAccessToken()` — returns a cached token, refreshes when within 60s of expiry
- `verifyFlutterwaveCharge(chargeId)` — wraps `GET /charges/:id` and returns `data`
- `initiateOrchestratorCharge(input)` — wraps the orchestrator POST

Cache the token in memory at module scope (or in a shared store if you're running multiple instances) — never re-fetch on every request. A minimal in-memory implementation:

```ts
// lib/flutterwave.ts
let cached: { token: string; expiresAt: number } | null = null;

export async function getFlutterwaveAccessToken(): Promise<string> {
  const now = Date.now();
  if (cached && now < cached.expiresAt - 60_000) return cached.token;

  const res = await fetch(
    'https://idp.flutterwave.com/realms/flutterwave/protocol/openid-connect/token',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: process.env.FLW_CLIENT_ID!,
        client_secret: process.env.FLW_CLIENT_SECRET!,
      }),
    },
  );
  if (!res.ok) throw new Error(`FLW auth failed: ${res.status}`);
  const json = (await res.json()) as { access_token: string; expires_in: number };
  cached = { token: json.access_token, expiresAt: now + json.expires_in * 1000 };
  return cached.token;
}
```

---

## API endpoints SellSnap uses

| Purpose | Method | Path |
| --- | --- | --- |
| OAuth token | `POST` | `idp.flutterwave.com/.../token` |
| Orchestrator charge (initiate) | `POST` | `/orchestration/direct-charges` |
| Verify charge | `GET` | `/charges/:id` |
| (Optional) List charges | `GET` | `/charges?page=&status=` |

Out of scope for v1: customers/payment_methods endpoints (orchestrator handles both inline), transfers, refunds, virtual accounts, subscriptions.

---

## Errors & retries

- Standard HTTP codes. `4xx` → fix the request; `5xx` or network error → safe to retry with the **same `X-Idempotency-Key`**.
- Don't reissue a new `reference` on retry — that orphans the original `Order`.
- If the token endpoint returns 401, the cached token may be revoked — clear the cache and refetch once before failing.

## Do / Don't

- ✅ Use OAuth 2.0; cache the access token; refresh 60s before expiry.
- ✅ Always send `X-Trace-Id` and (on writes) `X-Idempotency-Key`.
- ✅ Verify server-side via `GET /charges/:id` before marking any order paid.
- ✅ Compute the webhook HMAC over the **raw** request body and encode as **base64**.
- ✅ Compare `tx.status === "succeeded"` exactly.
- ✅ Make all handlers idempotent (webhook + callback may both fulfill).
- ✅ Store only references and IDs (`Order.transactionReference`, `Payment.gatewayReference`).
- ❌ Never use a static "secret key" as a bearer token — v4 doesn't work that way.
- ❌ Never send kobo as the Flutterwave `amount` — it wants major units.
- ❌ Never compare against `"success"` or `"successful"` — v4 says `"succeeded"`.
- ❌ Never parse JSON before verifying the webhook signature.
- ❌ Never store card data or log full payloads / access tokens / client secrets.
