import { z } from 'zod';

// ── Auth ──────────────────────────────────────────────────────────────────────

export const SignupSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: z.string().email('Invalid email address'),
  businessName: z.string().min(2, 'Business name must be at least 2 characters').max(100),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password is too long'),
});

export const LoginSchema = z.object({
  email: z.string().email('Invalid email address'),
  password: z.string().min(1, 'Password is required'),
});

export type SignupInput = z.infer<typeof SignupSchema>;
export type LoginInput = z.infer<typeof LoginSchema>;

export const ForgotPasswordSchema = z.object({
  email: z.string().email('Enter a valid email address'),
});

export const ResetPasswordSchema = z.object({
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(72, 'Password is too long'),
});

export type ForgotPasswordInput = z.infer<typeof ForgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof ResetPasswordSchema>;

// ── Product ───────────────────────────────────────────────────────────────────

export const ProductSchema = z.object({
  name: z.string().min(2, 'Product name must be at least 2 characters').max(200),
  description: z.string().min(10, 'Description must be at least 10 characters').max(2000),
  // Price is provided in naira by the user; the API converts to kobo before storing.
  price: z
    .number({ invalid_type_error: 'Price must be a number' })
    .positive('Price must be greater than 0')
    .max(10_000_000, 'Price cannot exceed ₦10,000,000'),
  imageUrl: z.string().url('Image URL is invalid'),
});

export type ProductInput = z.infer<typeof ProductSchema>;

// ── Checkout ──────────────────────────────────────────────────────────────────

export const CheckoutSchema = z.object({
  productId: z.string().uuid(),
  buyerEmail: z.string().email('Enter a valid email to receive your receipt').optional(),
  buyerName: z.string().min(2, 'Enter your name').max(100).optional(),
});

export type CheckoutInput = z.infer<typeof CheckoutSchema>;
