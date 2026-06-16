# Skill: Component Builder (SellSnap)

> Use whenever creating or refactoring a UI component for SellSnap. This skill turns the PRD's surfaces and edge cases into concrete, conversion-focused components styled with Vanilla CSS / CSS Modules.

## When to use

- Building any component for the seller dashboard, the public product page, the auth flow, or the post-payment screens
- Refactoring an existing component to match styling (Vanilla CSS) and code conventions
- Adding a shared primitive (button, input, badge, card)

## Before you build (load these)

1. [.agent/rules/design-system.md](file:///c:/Users/colli/Desktop/SellSnap/.agent/rules/design-system.md) — tokens, type scale, spacing, motion (Vanilla CSS specification)
2. [.agent/rules/code-style.md](file:///c:/Users/colli/Desktop/SellSnap/.agent/rules/code-style.md) — TypeScript, naming, prop typing rules
3. [.agent/rules/architecture.md](file:///c:/Users/colli/Desktop/SellSnap/.agent/rules/architecture.md) — to know which **surface** you're on (rules differ)

---

## SellSnap has three surfaces, with different rules

### 1. Public product page — `/p/[slug]` — the conversion surface

This is the page a buyer hits after tapping a link in WhatsApp or Instagram. It must load instantly and earn a stranger's trust in seconds. Per the PRD: "Product pages must load instantly (low latency)" and "Payment triggers order creation."

**Rules:**
- **Server component by default. No client JS unless absolutely required** (the Pay Now interaction is the only real candidate).
- No third-party scripts, analytics blobs, or heavy fonts here.
- **One primary CTA: Pay Now.** No competing buttons, no navigation chrome.
- Reserve image aspect ratio (1:1 aspect ratio) to prevent layout shift.
- Lazy-load anything below the fold; the hero product image is eager.
- Tap target ≥ 44px. Pay Now is full-width and **sticky to the bottom** of the viewport on mobile:
  ```css
  .sticky-footer {
    position: sticky;
    bottom: 0;
    width: 100%;
  }
  ```
- Trust cues are mandatory (see "Trust cues" below).

### 2. Seller dashboard — `/dashboard/*` — the operations surface

Authenticated. Sellers create products, copy links, and watch orders land. More interactivity is fine.

**Rules:**
- Server components for lists; client components only where state is real (forms, image upload, copy-link, status filters).
- Show **skeletons** for lists — never blank screens.
- **Empty states must guide the next action** ("You haven't created a product yet" → button to create one).
- New paid orders should surface immediately (PRD: dashboard updates on successful payment).

### 3. Auth — `/signup`, `/login` — the entry surface

Simple, friendly, mobile-first. One column, large fields, inline validation, clear errors, big tap targets. Styled using clean CSS Modules.

---

## Styling Guidelines (Vanilla CSS & CSS Modules)

SellSnap does **NOT** use Tailwind CSS. All components must be styled using standard CSS or CSS Modules (`.module.css`).

1. **Importing Styles:** Import CSS module files directly into components:
   ```tsx
   import styles from './component-name.module.css';
   ```
2. **Access Design Tokens:** Always use CSS variables from [tokens.css](file:///c:/Users/colli/Desktop/SellSnap/tokens/tokens.css):
   - Colors: `var(--color-primary)`, `var(--color-on-primary)`, `var(--color-surface)`, `var(--color-on-background)`, `var(--color-error)`, etc.
   - Fonts: Satoshi typography variables like `var(--typography-text-md-font-size)`, `var(--typography-text-md-font-family)`, etc.
3. **Responsive Styles:** Use native CSS media queries (e.g. `@media (min-width: 768px)`) for screen adaptivity.

---

## Component Placement & File Naming

Components live in `components/` — shared primitives (button, input, badge, card) go in `components/ui/`. Page-specific components live next to their route when not reusable (e.g. a component only used on the product page can stay co-located).

| Scope | Directory | Example |
|-------|-----------|---------|
| Shared primitives | `components/ui/` | `components/ui/button.tsx` |
| Feature-specific | `components/` | `components/product-price.tsx` |
| Page / route-specific | near the route file | co-located or in a `_components/` dir |

File naming: **kebab-case** for files (`product-price.tsx`, `pay-button.tsx`), **PascalCase** for component exports (`ProductPrice`, `PayButton`), **camelCase** for CSS module files (`product-price.module.css`).

---

## Next.js Image Optimization (`next/image`)

To avoid Cumulative Layout Shift (CLS) and ensure rapid page loads on mobile:
1. Always use Next.js `<Image>` from `next/image` rather than raw HTML `<img>` elements.
2. Provide explicit `width` and `height` properties or use the `fill` layout within an aspect-ratio container.
3. Add the `priority` attribute to above-the-fold product images (e.g., the product page hero image) so they load eagerly. Below-the-fold images must load lazily (default behavior).
4. Always provide descriptive `alt` text (e.g. `alt={productName}`).

---

## SSR & Hydration Mismatch Safety

Public product pages are server-rendered (SSR). Using client-only properties (like formatting dates based on the browser timezone, or showing window dimensions) will cause React hydration errors.
1. Wrap browser-specific calls in `useEffect` so they only execute after mount.
2. For dates/times, format them on the server or use a fallback until mounted:
   ```tsx
   const [mounted, setMounted] = useState(false);
   useEffect(() => setMounted(true), []);
    // Display placeholder or server-rendered fallback if !mounted
    ```

---

## App Router Patterns

### Error boundaries (`error.tsx`)
Place an `error.tsx` file in route segments that can fail (dashboard pages, product page). It catches rendering errors and shows a recoverable UI:

```tsx
// app/p/[slug]/error.tsx
"use client";

export default function ProductPageError({ error, reset }: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className={styles.container}>
      <p>Something went wrong loading this product.</p>
      <button onClick={() => reset()} className="btn btn-primary">
        Try again
      </button>
    </div>
  );
}
```

### Loading states (`loading.tsx`)
Place a `loading.tsx` in route segments to show instant skeleton UI while server components stream:

```tsx
// app/dashboard/orders/loading.tsx
export default function OrdersLoading() {
  return (
    <div className={styles.skeletonList}>
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className={styles.skeletonRow} />
      ))}
    </div>
  );
}
```

### Not-found (`not-found.tsx` + `notFound()`)
For invalid / deleted / expired product links (see PRD edge cases), call `notFound()` from a server component and create a `not-found.tsx`:

```tsx
// app/p/[slug]/not-found.tsx
import Link from 'next/link';
import styles from './not-found.module.css';

export default function ProductNotFound() {
  return (
    <div className={styles.container}>
      <h1 className="display-xs">Product not available</h1>
      <p>This link may be invalid or the product has been removed.</p>
    </div>
  );
}
```

```tsx
// inside app/p/[slug]/page.tsx
import { notFound } from 'next/navigation';

export default async function ProductPage({ params }: { params: { slug: string } }) {
  const product = await getProductBySlug(params.slug);
  if (!product) notFound();
  // ... render
}
```

### Navigation helpers
Use `redirect()` from `next/navigation` in server actions / server components — never `useRouter` on the server. Use `useRouter` only in client components.

```tsx
// server action
"use server";
import { redirect } from 'next/navigation';

export async function createProduct(formData: FormData) {
  const product = await db.product.create({ /* ... */ });
  redirect(`/dashboard/products/${product.id}`);
}
```

---

## Component Structure Examples

### 1. Static/Server Component (e.g. Price Display)

```tsx
// components/product-price.tsx
import { formatNaira } from '@/lib/money';
import styles from './product-price.module.css';

interface ProductPriceProps {
  /** Amount in kobo (minor unit) — SellSnap stores money this way */
  amountKobo: number;
  className?: string;
}

export function ProductPrice({ amountKobo, className }: ProductPriceProps) {
  const formatted = formatNaira(amountKobo);
  return (
    <span
      className={`${styles.price} ${className ?? ''}`}
      aria-label={`Price: ${formatted}`}
    >
      {formatted}
    </span>
  );
}
```

```css
/* components/product-price.module.css */
.price {
  font-family: var(--typography-text-xl-font-family);
  font-size: var(--typography-text-xl-font-size);
  font-weight: 700;
  line-height: var(--typography-text-xl-line-height);
  color: var(--color-on-background);
  font-variant-numeric: tabular-nums;
}
```

### 2. Client Component showing Zod Form Validation

```tsx
"use client";

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import styles from './input-field.module.css';

const emailSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

type FormData = z.infer<typeof emailSchema>;

export function BuyerEmailForm({ onSubmit }: { onSubmit: (data: FormData) => void }) {
  const { register, handleSubmit, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(emailSchema),
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
      <label htmlFor="buyer-email" className={styles.label}>
        Your Email Address
      </label>
      <input
        id="buyer-email"
        type="email"
        inputMode="email"
        {...register("email")}
        className={`${styles.input} ${errors.email ? styles.inputError : ''}`}
        placeholder="you@example.com"
        aria-describedby={errors.email ? "email-error" : undefined}
      />
      {errors.email && (
        <span id="email-error" className={styles.errorMessage} role="alert">
          {errors.email.message}
        </span>
      )}
    </form>
  );
}
```

```css
/* components/input-field.module.css */
.form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  width: 100%;
}
.label {
  font-family: var(--typography-text-sm-font-family);
  font-size: var(--typography-text-sm-font-size);
  font-weight: 500;
  color: var(--color-on-surface-variant);
}
.input {
  width: 100%;
  min-height: 44px;
  border-radius: 12px;
  border: 1px solid var(--color-outline);
  background-color: var(--color-surface);
  color: var(--color-on-surface);
  padding: 12px 16px;
  font-family: var(--typography-text-md-font-family);
  font-size: var(--typography-text-md-font-size);
  transition: border-color 0.2s ease;
}
.input:focus {
  outline: none;
  border-color: var(--color-primary);
}
.inputError {
  border-color: var(--color-error);
}
.errorMessage {
  font-family: var(--typography-text-xs-font-family);
  font-size: var(--typography-text-xs-font-size);
  color: var(--color-error);
  font-weight: 500;
}
```

### 3. Interactive Component (e.g. Async Action Button)

```tsx
"use client";

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import styles from './pay-button.module.css';

interface PayButtonProps {
  onClick: () => Promise<void>;
  label?: string;
  disabled?: boolean;
}

export function PayButton({ onClick, label = "Pay Now", disabled = false }: PayButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleTap = async () => {
    if (isLoading || disabled) return;
    setIsLoading(true);
    try {
      await onClick();
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <button
      onClick={handleTap}
      disabled={isLoading || disabled}
      className={styles.button}
    >
      {isLoading ? (
        <>
          <Loader2 className={styles.spinner} aria-hidden="true" />
          <span>Redirecting to payment...</span>
        </>
      ) : (
        <span>{label}</span>
      )}
    </button>
  );
}
```

```css
/* components/pay-button.module.css */
.button {
  width: 100%;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-radius: 12px;
  background-color: var(--color-primary);
  color: var(--color-on-primary);
  font-family: var(--typography-text-md-font-family);
  font-size: var(--typography-text-md-font-size);
  font-weight: 600;
  border: none;
  cursor: pointer;
  transition: opacity 0.2s ease;
  padding: 12px 16px;
}
.button:hover {
  opacity: 0.9;
}
.button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.spinner {
  animation: spin 1s linear infinite;
  height: 20px;
  width: 20px;
}
@keyframes spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}
```

---

## SellSnap-specific patterns

### Money display

Money is stored as integer kobo (see `architecture.md`). Always render via a single helper — never scatter `/100` math through components.

```ts
// lib/money.ts
export const formatNaira = (kobo: number) =>
  `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 2 })}`;
```

Use tabular figures class/style (`font-variant-numeric: tabular-nums;`) so prices align in lists and dashboards.

### Share-to-WhatsApp

Sellers ship through WhatsApp. The PRD's whole user flow ends at "Share link (WhatsApp, etc.)" — so this is one of the most-used affordances. Make it one tap with two paths:

- Native: `navigator.share({ url, title, text })` where supported
- Fallback: `https://wa.me/?text=<encoded product name + URL>`
- Plus a plain "Copy link" button with a tiny confirmation toast

### Order status

Map status → token + label + icon. Never communicate status by color alone (accessibility + PRD parity with statuses):

- `pending` → `var(--color-warning)`, "Awaiting payment"
- `paid` → `var(--color-primary)`, "Paid"
- `failed` → `var(--color-error)`, "Failed"

### Trust cues (mandatory on `/p/[slug]`)

Buyers are paying a stranger from a link — per the SWOT, "user trust for new platforms" is a real threat. Every product page must show:

- The **seller's business name** (visible, near the product name)
- A **single clear price** (no hidden fees, no upsells)
- **"Secure payment via Flutterwave"** near the Pay Now button (SellSnap uses Flutterwave v3, not Paystack)
- A clear **post-payment confirmation** with an order reference (reassures the buyer the order exists)

---

## State coverage — the full set, every time

For any component you build, ship all relevant states from this list. The PRD's edge cases map onto these directly:

| State | Use |
| --- | --- |
| **Default** | happy path |
| **Loading** | skeletons for content, spinners for actions |
| **Empty** | friendly + a next-action button (e.g. "Create your first product") |
| **Error** | readable message + recovery path |
| **Disabled** | visually distinct from default |
| **Success** | confirmation toast / banner / screen |
| **Unavailable** | product pages: "Product not available" (invalid / deleted / expired link) |
| **Retry** | failed payment screen offers a Retry action |
| **Validation** | inline error, `var(--color-error)` text, near the offending field |

If a component can be in a state and you didn't ship UI for it, it isn't done.

---

## Form Layout Patterns (Create Product)

The "Create Product" form is a core conversion flow. Follow this structure:

**Fields:**
- Product name (text input, required)
- Price (text input with `inputMode="decimal"`, required — value in naira, convert to kobo on submit)
- Description (textarea, optional)
- Image upload (file input with image preview)

**Rules:**
- One column layout, full-width fields on mobile.
- Labels sit above inputs, never as placeholders.
- Price input uses `inputMode="decimal"` and shows a `₦` prefix.
- Image upload shows a preview before submit.
- Submit button is full-width, primary, and disabled while submitting.
- All fields validated with Zod before submission (shared schema in `lib/validation/`).
- On server error: show a non-destructive error banner above the form; preserve entered values.

```tsx
"use client";

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { createProduct } from '@/lib/actions/product';
import styles from './create-product-form.module.css';

const productSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  priceNaira: z.coerce.number().positive("Price must be greater than 0"),
  description: z.string().optional(),
});

type FormData = z.infer<typeof productSchema>;

export function CreateProductForm() {
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError } = useForm<FormData>({
    resolver: zodResolver(productSchema),
  });

  const onSubmit = async (data: FormData) => {
    const result = await createProduct({
      name: data.name,
      priceKobo: Math.round(data.priceNaira * 100),
      description: data.description ?? '',
    });
    if (result?.error) {
      setError("root", { message: result.error });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className={styles.form}>
      {errors.root && (
        <div className={styles.banner} role="alert">{errors.root.message}</div>
      )}
      <label htmlFor="name">Product Name</label>
      <input id="name" {...register("name")} className={errors.name ? styles.inputError : ''} />
      {errors.name && <span className={styles.error}>{errors.name.message}</span>}

      <label htmlFor="price">Price (₦)</label>
      <input id="price" type="text" inputMode="decimal" {...register("priceNaira")} className={errors.priceNaira ? styles.inputError : ''} />
      {errors.priceNaira && <span className={styles.error}>{errors.priceNaira.message}</span>}

      <label htmlFor="description">Description (optional)</label>
      <textarea id="description" {...register("description")} rows={3} />

      <button type="submit" disabled={isSubmitting} className="btn btn-primary btn-lg">
        {isSubmitting ? "Creating..." : "Create Product"}
      </button>
    </form>
  );
}
```

---

## Email Notification Patterns

Seller email notifications are triggered after a successful payment. These are non-blocking — never delay the buyer's response.

**Architecture:**
- Email sending lives in `lib/email.ts` and uses a transactional provider (e.g. Resend).
- Call it from the payment verification handler after the order is marked `paid`, but **do not await it** in the request path:
  ```ts
  // Don't block on email
  void sendOrderConfirmationEmail(order, product, seller);
  ```

**Component side:**
- Dashboard shows an email-sent indicator on orders (small `📧 Sent` badge next to paid orders).
- No UI component needs to wait for email status — the dashboard order list shows the order as `paid` immediately.

**Template components:**
- Email content is rendered as server components returning HTML strings (React Email or raw JSX → HTML). These are not client-rendered React components.

---

## Testing Conventions

Write tests for every component that contains logic (conditional rendering, state transitions, async actions). Use Vitest + React Testing Library.

**What to test:**
- States from the state coverage table — at minimum: default, loading, error, empty, disabled.
- Accessibility: `@testing-library/jest-dom` matchers like `toBeInTheDocument()`, `toHaveAccessibleName()`, `toHaveAttribute()`.
- Async interactions: click → loading → success/failure transition.

**What not to test:**
- Pure presentational components with no logic (they're covered by the design system spec).
- CSS styles (visual regression is out of scope for v1).

**File naming:** tests sit next to the component as `component-name.test.tsx`.

```tsx
// components/pay-button.test.tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PayButton } from './pay-button';

describe('PayButton', () => {
  it('renders with default label', () => {
    render(<PayButton onClick={async () => {}} />);
    expect(screen.getByRole('button', { name: /pay now/i })).toBeInTheDocument();
  });

  it('shows loading state on click', async () => {
    const user = userEvent.setup();
    render(<PayButton onClick={async () => {}} />);
    await user.click(screen.getByRole('button'));
    expect(screen.getByText(/redirecting/i)).toBeInTheDocument();
  });
});
```

---

## Accessibility (mobile-first, in-app browser context)

WhatsApp and Instagram in-app browsers are the dominant traffic source. Components must work without help.

- Semantic HTML: real `<button>` for actions, `<a>` for links, `<label>` for inputs
- Visible focus rings (don't override default focus)
- `inputmode="decimal"` on the price field; `inputmode="email"` on email
- 44px minimum tap target
- WCAG AA contrast minimum; never status-by-color-alone
- Respect `prefers-reduced-motion`
- `alt` on every image (product name is fine)

---

## Checklist before "done"

- [ ] Right surface, right rules (public page = lean & trust-forward, dashboard = interactive, auth = simple)
- [ ] Server vs client chosen correctly (default server; `/p/[slug]` especially)
- [ ] Props typed; no `any`; money props in kobo
- [ ] Uses design tokens (Satoshi typography, CSS Module vars from `tokens.css`), not hardcoded styles or Tailwind utility classes
- [ ] Mobile-first; 44px tap targets; correct `inputmode` on price/email fields
- [ ] All relevant states from the table above are implemented
- [ ] Payment-adjacent components disable on tap (no double-submit)
- [ ] Trust cues present on any public-page component (business name, secure-payment with Flutterwave, single clear price)
- [ ] PRD edge cases handled where applicable (Product not available, payment Retry, prevent submission on missing details)
- [ ] Accessibility: semantic HTML, alt text, focus visible, status not by color alone
- [ ] On `/p/[slug]`: no client JS unless needed; image aspect-ratio reserved; below-fold lazy
- [ ] Next.js image component (`next/image`) used correctly with priority loading for hero image
- [ ] Hydration safety handled for server-rendered components
- [ ] Error boundary (`error.tsx`) and loading state (`loading.tsx`) present where needed
- [ ] `notFound()` called for invalid/deleted products; `not-found.tsx` renders gracefully
- [ ] Form fields use correct `inputMode`; Zod validation shared between client and server
- [ ] Email notifications are non-blocking (`void` call, never awaited)
- [ ] Tests cover component states (loading, error, empty, disabled, success)
- [ ] `npm run lint` passes