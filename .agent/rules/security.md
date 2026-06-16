---
trigger: always_on
---

# Rule: Security & Compliance

> Non-negotiable. Payment software handling real money for first-time buyers of a new platform — get this right.

## Input validation

- Validate and sanitize **all** inputs **server-side** with Zod — never trust the client.
- Reject malformed product data before it reaches the DB (missing name/price/image → block submission).
- Enforce types and ranges: price is a positive integer (kobo); email is a valid email.

## Authentication & sessions

- Hash passwords with **bcrypt or argon2**. Never store or log plaintext passwords.
- Sessions via **HTTP-only, Secure, SameSite** cookies. No tokens in localStorage.
- Protect all `/dashboard/*` routes; a seller can only read/mutate their own products and orders (enforce `userId` ownership checks on every query).
- Rate-limit auth endpoints (login, signup) to slow brute force.

## Payments (Flutterwave)

- **Never trust a client-side success callback.** Confirm every payment server-side via the Flutterwave verify endpoint **and** the webhook before marking an order `paid`. (See `skills/flutterwave-integration/SKILL.md`.)
- **Verify the webhook signature** on every incoming webhook: compare the `verif-hash` header to `FLW_SECRET_HASH`. Reject mismatches with `401` before doing any work.
- On verify, confirm **all** of: status is `successful`, `tx_ref` matches the order, amount paid ≥ expected amount, currency is `NGN`. A mismatch is a failed/ suspicious payment — do not fulfill.
- **Never store raw card data.** All card handling stays inside Flutterwave's hosted/inline checkout. SellSnap only stores references and status.
- Rate-limit the payment-initiation endpoint.

## Duplicate / replay protection

- `Order.transactionReference` and `Payment.gatewayReference` are unique at the DB level.
- Webhook handlers are **idempotent**: re-delivered events for an already-`paid` order are a safe no-op.
- Block and notify on duplicate-transaction attempts; never double-record or double-fulfill.

## Secrets & configuration

- All secrets in environment variables: `FLW_SECRET_KEY`, `FLW_PUBLIC_KEY`, `FLW_SECRET_HASH`, `DATABASE_URL`, session secret, email + storage keys.
- **Never** commit secrets or hardcode keys. Keep a `.env.example` with names only.
- Validate required env vars at boot; fail fast if missing.
- Use **test keys** in development, live keys only in production.

## Transport & data

- HTTPS everywhere; the webhook endpoint must be HTTPS.
- Encrypt sensitive data at rest where applicable.
- Don't log secrets, full payment payloads, or PII. Log references and status only.

## Error surfaces

- Return generic error messages to buyers/sellers; keep detailed errors in server logs.
- No stack traces, DB errors, or gateway payloads exposed to the client.

## Compliance

- Align with Nigerian payment regulations and Flutterwave's requirements.
- Collect only the data the product needs (minimal PII).