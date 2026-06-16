'use server';

import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { SignupSchema, LoginSchema, ForgotPasswordSchema, ResetPasswordSchema } from '@/lib/validation';
import bcrypt from 'bcryptjs';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { sendEmail, sendWelcomeEmail, sendPasswordChangedEmail } from '@/lib/email';

// Simple in-memory rate limiter (resets on server restart)
const passwordResetLimiter = new Map<string, number>();
const RATE_LIMIT_MS = 60_000; // 1 minute

function checkResetRateLimit(email: string): boolean {
  const now = Date.now();
  const last = passwordResetLimiter.get(email);
  if (last && now - last < RATE_LIMIT_MS) return false;
  passwordResetLimiter.set(email, now);

  // Periodic cleanup
  if (passwordResetLimiter.size > 1000) {
    const cutoff = now - RATE_LIMIT_MS * 2;
    for (const [key, ts] of passwordResetLimiter) {
      if (ts < cutoff) passwordResetLimiter.delete(key);
    }
  }
  return true;
}

export async function signup(_prevState: { ok: boolean; errors: Record<string, string[]> } | null, formData: FormData) {
  const raw = {
    name: formData.get('name') as string,
    email: formData.get('email') as string,
    businessName: formData.get('businessName') as string,
    password: formData.get('password') as string,
  };

  const parsed = SignupSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return { ok: false, errors: fieldErrors };
  }

  const existing = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (existing) {
    return { ok: false, errors: { email: ['An account with this email already exists'] } };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  const user = await db.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      businessName: parsed.data.businessName,
      passwordHash,
    },
  });

  const session = await getSession();
  session.userId = user.id;
  session.name = user.name;
  session.email = user.email;
  session.businessName = user.businessName;
  await session.save();

  sendWelcomeEmail({ email: user.email, name: user.name }).catch((err) => {
    console.error('[auth] Welcome email error:', err);
  });

  revalidatePath('/');
  redirect('/onboarding');
}

export async function login(_prevState: { ok: boolean; errors: Record<string, string[]> } | null, formData: FormData) {
  const raw = {
    email: formData.get('email') as string,
    password: formData.get('password') as string,
  };

  const parsed = LoginSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return { ok: false, errors: fieldErrors };
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });
  if (!user) {
    return { ok: false, errors: { email: ['Invalid email or password'] } };
  }

  const valid = await bcrypt.compare(parsed.data.password, user.passwordHash);
  if (!valid) {
    return { ok: false, errors: { password: ['Invalid email or password'] } };
  }

  const session = await getSession();
  session.userId = user.id;
  session.name = user.name;
  session.email = user.email;
  session.businessName = user.businessName;
  await session.save();

  revalidatePath('/');
  redirect('/dashboard');
}

export async function forgotPassword(
  _prevState: { ok: boolean; message?: string; errors: Record<string, string[]> } | null,
  formData: FormData
) {
  const email = formData.get('email') as string;

  const parsed = ForgotPasswordSchema.safeParse({ email });
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.flatten().fieldErrors as Record<string, string[]>,
    };
  }

  const user = await db.user.findUnique({ where: { email: parsed.data.email } });

  if (user) {
    if (!checkResetRateLimit(user.email)) {
      return {
        ok: true,
        message: 'If an account with that email exists, a reset link has been sent.',
        errors: {} as Record<string, string[]>,
      };
    }

    const resetToken = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

    await db.user.update({
      where: { id: user.id },
      data: { resetToken, resetTokenExpiresAt: expiresAt },
    });

    const resetUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/auth/reset?token=${resetToken}`;
    const resetHtml = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Reset your SellSnap password</title>
<style>
  body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;margin:0;padding:0;background:#f5f5f5}
  .wrapper{padding:24px 16px}
  .card{max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px;box-shadow:0 1px 3px rgba(0,0,0,.08)}
  h1{font-size:22px;color:#5b5ef4;margin:0 0 8px}
  p{margin:8px 0;color:#333;line-height:1.5}
  .btn{display:inline-block;background:#5b5ef4;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0}
  .footer{color:#999;font-size:12px;margin-top:32px;text-align:center}
  @media(max-width:480px){.card{padding:20px 16px}h1{font-size:20px}.btn{display:block;text-align:center}}
</style>
</head>
<body>
<div class="wrapper">
  <div class="card">
    <h1>Reset your password</h1>
    <p>Click the button below to reset your SellSnap password. This link expires in 1 hour.</p>
    <a class="btn" href="${resetUrl}">Reset password</a>
    <p style="color:#999;font-size:12px">If you didn't request this, you can safely ignore this email.</p>
    <p class="footer">This is an automated message from SellSnap.</p>
  </div>
</div>
</body>
</html>`;

    sendEmail({
      to: user.email,
      subject: 'Reset your SellSnap password',
      html: resetHtml,
    }).catch((err) => {
      console.error('[auth] Failed to send password reset email:', err);
    });
  }

  return {
    ok: true,
    message: 'If an account with that email exists, a reset link has been sent.',
    errors: {} as Record<string, string[]>,
  };
}

export async function logout() {
  const session = await getSession();
  session.destroy();
  redirect('/auth');
}

export async function resetPassword(
  _prevState: { ok: boolean; errors: Record<string, string[]> } | null,
  formData: FormData
) {
  const token = formData.get('token') as string;
  const password = formData.get('password') as string;

  const parsed = ResetPasswordSchema.safeParse({ password });
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.flatten().fieldErrors as Record<string, string[]> };
  }

  if (!token) {
    return { ok: false, errors: { token: ['Invalid or missing reset token.'] } };
  }

  const user = await db.user.findFirst({
    where: { resetToken: token, resetTokenExpiresAt: { gt: new Date() } },
  });

  if (!user) {
    return { ok: false, errors: { token: ['This reset link is invalid or has expired.'] } };
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash, resetToken: null, resetTokenExpiresAt: null },
  });

  sendPasswordChangedEmail({ email: user.email, name: user.name }).catch((err) => {
    console.error('[auth] Password changed email error:', err);
  });

  revalidatePath('/auth');
  redirect('/auth');
}
