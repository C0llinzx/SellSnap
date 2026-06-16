# Skill: API Route Scaffolder

> Use when creating a Next.js App Router API route or server action. Produces validated, secure, typed endpoints. Pairs with `workflows/new-api-route.md`.

## Before you build

1. Read `.agents/rules/security.md` (validation, auth, ownership, secrets).
2. Read `.agents/rules/code-style.md` (typed results, error handling).
3. Ask: **does this need to be a route at all?** Prefer **server actions** for dashboard mutations. Use route handlers for webhooks and anything external systems must call.

## Every route/handler must

- **Validate input with Zod** at the top. Reject invalid input with `400` before any logic.
- **Authenticate & authorize.** Protected routes check the session; enforce that the seller owns the resource (`userId` match) on every read/write.
- **Return typed, consistent results.** Success and failure shapes are predictable.
- **Handle errors gracefully.** Try/catch around DB and external calls; log with context; never leak stack traces or gateway payloads to the client.
- **Touch secrets only via `process.env`.** Never expose secret keys client-side.
- **Be idempotent where it matters** (anything payment-related).

## Template (route handler)

```ts
// app/api/products/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@/lib/db';
import { getSession } from '@/lib/auth';

const CreateProductSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
  priceKobo: z.number().int().positive(),   // money is kobo
  imageUrl: z.string().url(),
});

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  const parsed = CreateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: 'Invalid input' }, { status: 400 });
  }

  try {
    const product = await prisma.product.create({
      data: {
        userId: session.userId,            // ownership comes from session, never the body
        name: parsed.data.name,
        description: parsed.data.description,
        price: parsed.data.priceKobo,
        imageUrl: parsed.data.imageUrl,
        uniqueSlug: generateUniqueSlug(),  // collision-safe slug
      },
    });
    return NextResponse.json({ ok: true, data: { slug: product.uniqueSlug } }, { status: 201 });
  } catch (err) {
    console.error('[products.create] failed', err);
    return NextResponse.json({ ok: false, error: 'Could not create product' }, { status: 500 });
  }
}
```

## Status codes

- `200/201` success · `400` bad input · `401` unauthenticated · `403` not owner · `404` missing · `409` duplicate · `500` server error.

## Payment routes — extra rules

- For Flutterwave routes/webhooks, follow `skills/flutterwave-integration/SKILL.md`: verify signatures, verify transactions server-side, keep handlers idempotent.

## Checklist before done

- [ ] Server action vs route handler chosen correctly
- [ ] Zod validation at the boundary
- [ ] Auth + ownership enforced
- [ ] Typed `{ ok, ... }` results
- [ ] Errors caught, logged, not leaked
- [ ] Secrets only via env
- [ ] `npm run lint` passes
