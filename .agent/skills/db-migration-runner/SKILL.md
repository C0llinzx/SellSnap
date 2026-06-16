# Skill: DB Migration Runner

> Use when changing the database schema — adding models/fields, indexes, constraints, or altering types. SellSnap uses **Prisma + PostgreSQL**. Migrations are code: reviewed, versioned, reversible-by-thought.

## Before you migrate

1. Confirm the change matches the data models in `.agents/rules/architecture.md` (the source of truth).
2. Check naming/types against `.agents/rules/code-style.md` (UUID ids, kobo integers for money, UTC timestamps, snake_case columns).
3. Never edit a migration that has already been applied to a shared/production DB — write a **new** one forward.

## Workflow

1. Edit `prisma/schema.prisma` to reflect the desired state.
2. Create + apply the migration in dev:
   ```bash
   npx prisma migrate dev --name <short_descriptive_name>
   ```
   e.g. `--name add_order_transaction_reference_unique`
3. Inspect the generated SQL in `prisma/migrations/<timestamp>_<name>/migration.sql`. Confirm it does only what you intended.
4. Regenerate the client if needed: `npx prisma generate`.
5. Verify with `npx prisma studio` or a quick query.

## Production / deploy

- Apply pending migrations with **`npx prisma migrate deploy`** (never `migrate dev` in production — it can reset data).
- Run migrations as part of the deploy step, before the app starts serving.

## Schema rules for SellSnap

- **IDs:** UUID primary keys.
- **Money:** integer columns in **kobo** (minor units). Never `Float`/`Decimal` for stored money.
- **Timestamps:** `createdAt`/`paidAt` in UTC (`@default(now())`).
- **Uniqueness (critical for payments):**
  - `Product.uniqueSlug` — `@unique` and indexed (used on the hot public page).
  - `Order.transactionReference` — `@unique` (this is the Flutterwave `tx_ref`; prevents duplicate orders).
  - `Payment.gatewayReference` — `@unique` (final DB guard against duplicate fulfillment).
- **Relations:** explicit foreign keys (`userId`, `productId`, `orderId`) with appropriate `onDelete` behavior.
- **Enums:** model `Order.status` as an enum (`pending | paid | failed`).
- Index any column used in dashboard list filters (e.g. `Order.productId`, `Product.userId`).

## Safety checklist

- [ ] Change matches architecture.md data models
- [ ] Money stays integer/kobo; ids are UUID; timestamps UTC
- [ ] Required unique constraints present (slug, transactionReference, gatewayReference)
- [ ] Generated SQL reviewed — no unintended drops or data loss
- [ ] Destructive change? Back up / confirm before applying to shared DB
- [ ] `migrate deploy` (not `migrate dev`) used for production
- [ ] App still builds; `npx prisma generate` run
