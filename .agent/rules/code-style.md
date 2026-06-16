---
trigger: always_on
---

# Rule: Code Style

> Conventions for all code in SellSnap. Clarity over cleverness — a junior dev should be able to read it.

## Language

- **TypeScript everywhere**, `strict: true`. No `any` unless justified with a comment.
- Prefer explicit return types on exported functions and server actions.
- Use `const` by default; `let` only when reassignment is real.

## Naming

- `camelCase` — variables, functions
- `PascalCase` — React components, types, interfaces
- `kebab-case` — route folders/files where idiomatic for Next.js
- `SCREAMING_SNAKE_CASE` — env vars and true constants
- Boolean names read as predicates: `isPaid`, `hasImage`, `canRetry`

## Components

- Small and single-purpose. If a component does two things, split it.
- **Server-first.** Add `"use client"` only when you need interactivity, state, or browser APIs.
- Props are typed with an explicit `interface`/`type`. No untyped prop bags.
- No inline business logic in JSX — extract to helpers/hooks.

## Validation

- Use **Zod** for every external input boundary: forms, API routes, webhooks, env.
- Define schemas in `/lib/validation` and reuse them on client and server.
- Parse and narrow at the edge; the rest of the code trusts validated types.

## Error handling

- **Fail loudly in dev, gracefully for users.** Never surface stack traces to buyers.
- Server actions / API routes return typed results, e.g. `{ ok: true, data }` or `{ ok: false, error }`.
- Wrap external calls (Flutterwave, email, storage) in try/catch and log with context.
- Never swallow errors silently.

## Money

- All stored amounts are **integers in kobo (minor units)**.
- Convert to naira only at the Flutterwave boundary (`kobo / 100`).
- Centralize money helpers (`toMajorUnits`, `formatNaira`) — don't scatter `/100` math.
- Format display as `₦` with thousands separators.

## Async & data

- `async/await` only; no raw `.then()` chains.
- One Prisma client singleton from `/lib/db.ts` (avoid connection exhaustion in dev).
- Keep DB queries close to where data is used (server components / actions).

## Imports & structure

- Absolute imports via a path alias (`@/lib`, `@/components`).
- Group imports: external → internal → relative.
- One component per file; colocate small helpers, extract shared ones to `/lib`.

## Secrets & config

- **Never hardcode secrets or keys.** All via `process.env`.
- Validate required env vars at startup with a Zod schema.
- Maintain `.env.example` listing every required variable (no real values).

## Comments & commits

- Comment the *why*, not the *what*. Code should explain itself.
- Conventional commits: `feat:`, `fix:`, `chore:`, `refactor:`, `docs:`. Small, focused commits.

## Formatting

- Prettier + ESLint enforced. Run `npm run lint` before considering work done.
- 2-space indent, single quotes, trailing commas where valid.