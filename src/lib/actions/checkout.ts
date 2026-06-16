'use server';

import { db } from '@/lib/db';
import { initializePayment } from '@/lib/flutterwave';
import { redirect } from 'next/navigation';
import { logPaymentEvent } from '@/lib/paymentLog';

export async function checkout(slug: string, formData: FormData) {
  const email = formData.get('email') as string;
  const name = (formData.get('name') as string) || 'Buyer';

  if (!email) {
    throw new Error('Email is required');
  }

  const product = await db.product.findUnique({ where: { uniqueSlug: slug } });
  if (!product) {
    throw new Error('Product not found');
  }

  const txRef = crypto.randomUUID();

  const order = await db.order.create({
    data: {
      productId: product.id,
      buyerEmail: email,
      amount: product.price,
      status: 'pending',
      transactionReference: txRef,
    },
  });

  logPaymentEvent('init', {
    orderId: order.id,
    transactionRef: txRef,
    message: `Payment initiated for ${product.name} (₦${(product.price / 100).toLocaleString()})`,
    metadata: { productId: product.id, amount: product.price, email, name },
  });

  const redirectUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/api/payments/callback?orderId=${order.id}`;

  const result = await initializePayment({
    txRef,
    amount: product.price,
    customerEmail: email,
    customerName: name,
    productName: product.name,
    redirectUrl,
  });

  if (!result.ok) {
    await db.order.update({
      where: { id: order.id },
      data: { status: 'failed' },
    });
    logPaymentEvent('init_failed', {
      orderId: order.id,
      transactionRef: txRef,
      message: result.error,
      metadata: { error: result.error },
    });
    throw new Error(result.error);
  }

  logPaymentEvent('callback_redirected', {
    orderId: order.id,
    transactionRef: txRef,
    message: 'Redirecting buyer to payment gateway',
    metadata: { paymentLink: result.paymentLink },
  });

  redirect(result.paymentLink);
}
