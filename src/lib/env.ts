import { z } from 'zod';

/**
 * Validates required environment variables at module load time.
 * The app will throw on startup if any required variable is missing,
 * rather than failing silently at runtime inside a request handler.
 */
const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  FLW_SECRET_KEY: z.string().min(1),
  FLW_PUBLIC_KEY: z.string().min(1),
  FLW_SECRET_HASH: z.string().min(1),
  SMTP_HOST: z.string().optional().or(z.literal('')),
  SMTP_PORT: z.preprocess((val) => val === '' ? undefined : val, z.coerce.number().int().positive().optional()),
  SMTP_USER: z.string().optional().or(z.literal('')),
  SMTP_PASS: z.string().optional().or(z.literal('')),
  SMTP_FROM_EMAIL: z.string().regex(/^(.+\s)?<[^@]+@[^>]+>$|^[^@\s]+@[^@\s]+\.[^@\s]+$/, 'Must be a valid email or "Name <email>" format').optional().or(z.literal('')),
  CLOUDINARY_CLOUD_NAME: z.string().optional().or(z.literal('')),
  CLOUDINARY_API_KEY: z.string().optional().or(z.literal('')),
  CLOUDINARY_API_SECRET: z.string().optional().or(z.literal('')),
  NEXT_PUBLIC_BASE_URL: z.string().url(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

// Only validate on the server. NEXT_PUBLIC_* vars are safe on client.
const _env = envSchema.safeParse(process.env);

if (!_env.success && typeof window === 'undefined') {
  console.error('❌ Missing or invalid environment variables:');
  console.error(_env.error.flatten().fieldErrors);
  // In production, throw to hard-fail. In dev, warn so partial work is possible.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Invalid environment configuration. Check server logs.');
  }
}

export const env = (_env.success ? _env.data : process.env) as z.infer<typeof envSchema>;
