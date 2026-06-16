import { db } from '@/lib/db';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
const SLUG_LENGTH = 10;

/** Generate a cryptographically random string of a given length. */
function randomString(length: number): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => ALPHABET[b % ALPHABET.length])
    .join('');
}

/**
 * Generate a unique product slug.
 * Retries up to 5 times on the unlikely chance of a collision.
 * Throws if a unique slug cannot be found after max retries.
 */
export async function generateUniqueSlug(): Promise<string> {
  const MAX_RETRIES = 5;

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const slug = randomString(SLUG_LENGTH);
    const existing = await db.product.findUnique({ where: { uniqueSlug: slug } });
    if (!existing) return slug;
  }

  throw new Error('Could not generate a unique product slug after multiple attempts.');
}
