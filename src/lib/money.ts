/**
 * Money helpers for SellSnap.
 *
 * Rule: ALL amounts are stored as integers in the minor unit (kobo).
 * Convert to naira ONLY at display or Flutterwave API boundaries.
 * Never use floats for money.
 */

/** Convert kobo (integer) → naira (float, for display or Flutterwave init). */
export function toMajorUnits(kobo: number): number {
  return kobo / 100;
}

/** Convert naira (user input) → kobo (integer, for DB storage). */
export function toMinorUnits(naira: number): number {
  return Math.round(naira * 100);
}

/**
 * Format a kobo amount as a Nigerian naira string.
 * e.g. 150000 → "₦1,500.00"
 */
export function formatNaira(kobo: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 2,
  }).format(toMajorUnits(kobo));
}
