import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyAndProcessPayment } from '@/lib/payments';
import { logPaymentEvent } from '@/lib/paymentLog';

export async function POST(request: NextRequest) {
  const start = Date.now();

  try {
    const body = await request.json();
    const signature = request.headers.get('verif-hash');

    if (!signature || signature !== process.env.FLW_SECRET_HASH) {
      console.warn('[webhook] Invalid signature:', signature);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    const { event, data } = body;

    if (event !== 'charge.completed' && event !== 'transfer.completed') {
      return NextResponse.json({ status: 'ignored' });
    }

    const txRef = data.tx_ref as string;
    const flwRef = String(data.id);

    if (!txRef) {
      return NextResponse.json({ error: 'Missing tx_ref' }, { status: 400 });
    }

    logPaymentEvent('webhook_received', {
      transactionRef: txRef,
      message: `Webhook received: ${event} (flwRef: ${flwRef})`,
      metadata: { flwRef, event, amount: data.amount, currency: data.currency },
    });

    const order = await db.order.findUnique({
      where: { transactionReference: txRef },
      include: { product: { include: { user: true } } },
    });

    if (!order) {
      logPaymentEvent('order_not_found', {
        transactionRef: txRef,
        message: `Webhook: order not found for tx_ref ${txRef}`,
      });
      return NextResponse.json({ error: 'Order not found' }, { status: 404 });
    }

    if (order.status === 'paid') {
      logPaymentEvent('duplicate_skipped', {
        orderId: order.id,
        transactionRef: txRef,
        message: 'Webhook: order already paid',
      });
      return NextResponse.json({ status: 'already_processed' });
    }

    const notification = {
      sellerEmail: order.product.user?.email ?? '',
      sellerName: order.product.user?.name ?? 'Seller',
      productName: order.product.name,
      amountKobo: order.amount,
      buyerEmail: order.buyerEmail ?? undefined,
      orderId: order.id,
    };

    const result = await verifyAndProcessPayment(
      order.id,
      String(flwRef),
      notification
    );

    if (!result.success) {
      logPaymentEvent('verification_failed', {
        orderId: order.id,
        transactionRef: txRef,
        message: `Webhook: ${result.error}`,
        metadata: { error: result.error },
      });
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    const elapsed = Date.now() - start;
    logPaymentEvent('payment_processed', {
      orderId: order.id,
      transactionRef: txRef,
      message: `Payment processed via webhook in ${elapsed}ms`,
      metadata: { elapsed, flwRef },
    });

    return NextResponse.json({ status: 'success' });
  } catch (err) {
    console.error('[webhook] Error:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
