'use server';

import { db } from '@/lib/db';
import { getSession } from '@/lib/auth';
import { generateUniqueSlug } from '@/lib/slug';
import { sendOnboardingCompleteEmail, sendProductPublishedEmail } from '@/lib/email';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

// ── Bank cache (in-memory, 24h TTL) ─────────────────────────────────
let bankCache: { data: { code: string; name: string }[]; ts: number } | null = null;
const BANK_CACHE_TTL = 24 * 60 * 60 * 1000;

const BANK_ALIASES: Record<string, string[]> = {
  'opay': ['Paycom'],
  'palmpay': ['PalmPay'],
  'moniepoint': ['Moniepoint MFB'],
  'kuda': ['Kuda Microfinance Bank'],
  'access': ['Access Bank'],
  'gtb': ['Guaranty Trust Bank', 'GTBank'],
  'first bank': ['First Bank'],
  'uba': ['UBA'],
  'zenith': ['Zenith Bank'],
  'union': ['Union Bank'],
  'fidelity': ['Fidelity Bank'],
  'polaris': ['Polaris Bank'],
  'sterling': ['Sterling Bank'],
  'wema': ['Wema Bank'],
  'stanbic': ['Stanbic IBTC'],
  'ecobank': ['Ecobank'],
  'providus': ['Providus Bank'],
  'taj': ['TAJ Bank'],
  'globus': ['Globus Bank'],
  'suntrust': ['SunTrust Bank'],
  'coronation': ['Coronation Bank'],
  'heritage': ['Heritage Bank'],
  'keystone': ['Keystone Bank'],
  'unity': ['Unity Bank'],
  'parkway': ['Parkway', 'ReadyCash'],
  'cellulant': ['Cellulant'],
  'flutterwave': ['Flutterwave'],
};

export async function saveOnboardingStep(data: { step: number; formData: FormData }) {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const { step, formData: fd } = data;

  if (step === 1) {
    const name = fd.get('name') as string;
    const description = fd.get('description') as string;
    const price = parseInt(fd.get('price') as string, 10);
    const imageUrl = (fd.get('imageUrl') as string) || '';

    if (name && !isNaN(price) && price > 0) {
      const slug = await generateUniqueSlug();

      const products = await db.product.findMany({ where: { userId: session.userId }, take: 1 });
      if (products.length === 0) {
        const product = await db.product.create({
          data: {
            userId: session.userId,
            name,
            description: description || 'Check out my product!',
            price: Math.round(price * 100),
            imageUrl: imageUrl || '/placeholder-product.svg',
            uniqueSlug: slug,
            isPlaceholder: false,
          },
        });

        const productUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/p/${slug}`;
        sendProductPublishedEmail({
          email: session.email ?? '',
          name: session.name ?? '',
          productName: product.name,
          productUrl,
        }).catch((err) => {
          console.error('[onboarding] Product published email error:', err);
        });
      } else {
        await db.product.update({
          where: { id: products[0].id },
          data: {
            name,
            description: description || products[0].description,
            price: Math.round(price * 100),
            imageUrl: imageUrl || products[0].imageUrl,
            isPlaceholder: false,
          },
        });
      }
    }
    await db.user.update({ where: { id: session.userId }, data: { onboardingStep: 2 } });
  }

  if (step === 2) {
    const bankCode = fd.get('bankCode') as string;
    const accountNumber = fd.get('accountNumber') as string;
    const accountName = fd.get('accountName') as string;
    const bankName = fd.get('bankName') as string;
    const subaccountId = fd.get('subaccountId') as string;

    if (subaccountId && bankCode && accountNumber && accountName) {
      await db.user.update({
        where: { id: session.userId },
        data: {
          bankCode,
          accountNumber,
          accountName,
          bankName,
          subaccountId,
          onboardingStep: 3,
        },
      });
    } else {
      await db.user.update({ where: { id: session.userId }, data: { onboardingStep: 3 } });
    }
  }

  if (step === 3) {
    const username = fd.get('username') as string;
    await db.user.update({
      where: { id: session.userId },
      data: {
        ...(username ? { username } : {}),
        onboardingStep: 4,
        onboardingCompleted: true,
      },
    });

    const product = await db.product.findFirst({
      where: { userId: session.userId },
      orderBy: { createdAt: 'desc' },
    });
    const productUrl = product
      ? `${process.env.NEXT_PUBLIC_BASE_URL}/p/${product.uniqueSlug}`
      : `${process.env.NEXT_PUBLIC_BASE_URL}/dashboard`;

    sendOnboardingCompleteEmail({
      email: session.email ?? '',
      name: session.name ?? '',
      businessName: session.businessName ?? '',
      productUrl,
    }).catch((err) => {
      console.error('[onboarding] Complete email error:', err);
    });
  }

  revalidatePath('/onboarding');
  return { ok: true };
}

export async function skipStep(step: number) {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  if (step === 1) {
    const products = await db.product.findMany({ where: { userId: session.userId }, take: 1 });
    if (products.length === 0) {
      const slug = await generateUniqueSlug();
      const product = await db.product.create({
        data: {
          userId: session.userId,
          name: 'My Product',
          description: 'Check out my product!',
          price: 5000,
          imageUrl: '/placeholder-product.svg',
          uniqueSlug: slug,
          isPlaceholder: true,
        },
      });

      const productUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/p/${slug}`;
      sendProductPublishedEmail({
        email: session.email ?? '',
        name: session.name ?? '',
        productName: product.name,
        productUrl,
      }).catch((err) => {
        console.error('[onboarding] Product published email error:', err);
      });
    }
    await db.user.update({ where: { id: session.userId }, data: { onboardingStep: 2 } });
  }

  if (step === 2) {
    await db.user.update({
      where: { id: session.userId },
      data: { onboardingStep: 4, onboardingCompleted: true },
    });
  }

  if (step === 3) {
    await db.user.update({
      where: { id: session.userId },
      data: { onboardingStep: 4, onboardingCompleted: true },
    });
  }

  revalidatePath('/onboarding');
  return { ok: true };
}

export async function checkSlug(slug: string) {
  const existing = await db.product.findUnique({ where: { uniqueSlug: slug } });
  return { available: !existing };
}

export async function createProductWithSlug(formData: FormData) {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const name = formData.get('name') as string;
  const description = formData.get('description') as string;
  const price = parseInt(formData.get('price') as string, 10);
  const imageUrl = (formData.get('imageUrl') as string) || '';
  let slug = (formData.get('slug') as string) || '';

  slug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'product';

  // Collision handling: append -2, -3, etc.
  let finalSlug = slug;
  let counter = 1;
  while (await db.product.findUnique({ where: { uniqueSlug: finalSlug } })) {
    counter++;
    finalSlug = `${slug}-${counter}`;
  }

  const product = await db.product.create({
    data: {
      userId: session.userId,
      name: name || 'My Product',
      description: description || 'Check out my product!',
      price: isNaN(price) || price <= 0 ? 5000 : Math.round(price * 100),
      imageUrl: imageUrl || '/placeholder-product.svg',
      uniqueSlug: finalSlug,
      isPlaceholder: false,
    },
  });

  await db.user.update({
    where: { id: session.userId },
    data: { onboardingStep: 4, onboardingCompleted: true },
  });

  const productUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/p/${finalSlug}`;

  sendOnboardingCompleteEmail({
    email: session.email ?? '',
    name: session.name ?? '',
    businessName: session.businessName ?? '',
    productUrl,
  }).catch((err) => {
    console.error('[onboarding] Complete email error:', err);
  });

  await logEvent(session.userId, 'onboarding_completed', { productId: product.id, slug: finalSlug });

  revalidatePath('/onboarding');
  revalidatePath('/dashboard');
  return { ok: true, slug: finalSlug, productId: product.id };
}

export async function logEvent(userId: string, event: string, data?: Record<string, any>) {
  // Analytics stub — replace with real analytics provider later
  console.log(`[analytics] user=${userId} event=${event}`, data || '');
}

export async function checkUsername(username: string) {
  const session = await getSession();
  if (!session.userId) return { available: false };
  if (username.length < 3) return { available: false };
  const existing = await db.user.findFirst({
    where: { username, id: { not: session.userId } },
  });
  return { available: !existing };
}

export async function resolveAccount(formData: FormData) {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const accountNumber = formData.get('accountNumber') as string;
  const bankCode = formData.get('bankCode') as string;

  if (!accountNumber || accountNumber.length !== 10) {
    return { error: 'Enter a valid 10-digit account number' };
  }
  if (!bankCode) return { error: 'Select a bank' };

  try {
    const resp = await fetch('https://api.flutterwave.com/v3/accounts/resolve', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ account_number: accountNumber, account_bank: bankCode }),
    });
    const data = await resp.json();
    if (data.status === 'success' && data.data?.account_name) {
      return { accountName: data.data.account_name };
    }
    return { error: data.message || 'Could not verify account' };
  } catch {
    return { error: 'Verification failed. Check the account details.' };
  }
}

export async function createSubaccount(formData: FormData) {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const bankCode = formData.get('bankCode') as string;
  const accountNumber = formData.get('accountNumber') as string;
  const accountName = formData.get('accountName') as string;
  const bankName = formData.get('bankName') as string;

  try {
    const resp = await fetch('https://api.flutterwave.com/v3/subaccounts', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${process.env.FLW_SECRET_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        account_bank: bankCode,
        account_number: accountNumber,
        business_name: session.businessName || accountName,
        business_email: session.email,
        country: 'NG',
        split_type: 'percentage',
        split_value: 0.97,
      }),
    });
    const data = await resp.json();
    if (data.status === 'success' && data.data?.id) {
      await db.user.update({
        where: { id: session.userId },
        data: {
          subaccountId: String(data.data.id),
          bankCode,
          accountNumber,
          accountName,
          bankName,
        },
      });
      return { ok: true, subaccountId: String(data.data.id) };
    }
    return { error: data.message || 'Could not create payment account' };
  } catch {
    return { error: 'Failed to set up payment account. Try again.' };
  }
}

export async function getBanks() {
  // Return cached banks if still fresh
  if (bankCache && Date.now() - bankCache.ts < BANK_CACHE_TTL) {
    return bankCache.data;
  }

  const key = process.env.FLW_SECRET_KEY;
  if (!key || key === 'dummy_flw_secret_key') {
    console.warn('[getBanks] FLW_SECRET_KEY not configured — returning fallback bank list');
    const fallback = [
      { code: '035A', name: 'Palmpay' },
      { code: '100004', name: 'Paycom (OPay)' },
      { code: '50515', name: 'Moniepoint MFB' },
      { code: '50211', name: 'Kuda Microfinance Bank' },
      { code: '044', name: 'Access Bank' },
      { code: '058', name: 'Guaranty Trust Bank (GTBank)' },
      { code: '011', name: 'First Bank' },
      { code: '033', name: 'United Bank for Africa (UBA)' },
      { code: '057', name: 'Zenith Bank' },
      { code: '032', name: 'Union Bank' },
      { code: '070', name: 'Fidelity Bank' },
      { code: '076', name: 'Polaris Bank' },
      { code: '232', name: 'Sterling Bank' },
      { code: '035', name: 'Wema Bank' },
      { code: '221', name: 'Stanbic IBTC' },
      { code: '050', name: 'Ecobank' },
      { code: '214', name: 'First City Monument Bank (FCMB)' },
      { code: '084', name: 'Enterprise Bank' },
      { code: '082', name: 'Keystone Bank' },
      { code: '215', name: 'Unity Bank' },
      { code: '101', name: 'Providus Bank' },
      { code: '301', name: 'TAJ Bank' },
      { code: '001', name: 'Sterling Bank' },
    ];
    bankCache = { data: fallback, ts: Date.now() };
    return fallback;
  }

  try {
    console.log('[getBanks] Fetching from Flutterwave...');
    const resp = await fetch('https://api.flutterwave.com/v3/banks/NG', {
      headers: { Authorization: `Bearer ${key}` },
    });
    const data = await resp.json();
    console.log('[getBanks] Response status:', data.status, '| data length:', data.data?.length);

    if (data.status === 'success' && Array.isArray(data.data)) {
      const mapped = data.data.map((b: { id: number; code: string; name: string }) => ({
        code: b.code,
        name: b.name,
      }));
      bankCache = { data: mapped, ts: Date.now() };
      return mapped;
    }
    console.error('[getBanks] Unexpected response:', JSON.stringify(data).slice(0, 500));
    return [];
  } catch (err) {
    console.error('[getBanks] Fetch error:', err);
    return [];
  }
}

export async function getOnboardingData() {
  const session = await getSession();
  if (!session.userId) redirect('/auth');

  const user = await db.user.findUnique({
    where: { id: session.userId },
    include: { products: { take: 1, orderBy: { createdAt: 'desc' } } },
  });

  if (!user) redirect('/auth');

  return {
    step: user.onboardingStep,
    completed: user.onboardingCompleted,
    product: user.products[0] || null,
    username: user.username,
    bankAccount: user.accountNumber
      ? { bankCode: user.bankCode, accountNumber: user.accountNumber, accountName: user.accountName, bankName: user.bankName }
      : null,
  };
}
