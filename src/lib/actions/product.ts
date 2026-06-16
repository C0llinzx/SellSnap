'use server';

import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { generateUniqueSlug } from '@/lib/slug';
import { sendProductPublishedEmail } from '@/lib/email';
import { ProductSchema } from '@/lib/validation';
import { toMinorUnits } from '@/lib/money';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

export async function createProduct(formData: FormData) {
  const session = await requireAuth();

  const raw = {
    name: formData.get('name') as string,
    description: formData.get('description') as string,
    price: Number(formData.get('price')),
    imageUrl: formData.get('imageUrl') as string,
  };

  const parsed = ProductSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error('Invalid product data');
  }

  const uniqueSlug = await generateUniqueSlug();

  const product = await db.product.create({
    data: {
      userId: session.userId,
      name: parsed.data.name,
      description: parsed.data.description,
      price: toMinorUnits(parsed.data.price),
      imageUrl: parsed.data.imageUrl,
      uniqueSlug,
    },
  });

  const productUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/p/${uniqueSlug}`;

  sendProductPublishedEmail({
    email: session.email ?? '',
    name: session.name ?? '',
    productName: product.name,
    productUrl,
  }).catch((err) => {
    console.error('[product] Product published email error:', err);
  });

  revalidatePath('/dashboard/products');
  redirect('/dashboard/products');
}
