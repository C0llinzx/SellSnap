import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { verifyPayment } from '@/lib/flutterwave';
import { logPaymentEvent } from '@/lib/paymentLog';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orderId = searchParams.get('orderId');
    const transactionId = searchParams.get('transaction_id');

    if (!orderId) {
      return NextResponse.redirect(new URL('/', request.url));
    }

    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { product: { include: { user: true } } },
    });

    if (!order) {
      logPaymentEvent('order_not_found', {
        orderId,
        message: 'Callback: order not found',
      });
      return NextResponse.redirect(new URL('/', request.url));
    }

    logPaymentEvent('callback_received', {
      orderId: order.id,
      transactionRef: order.transactionReference,
      message: `Callback received (transaction_id: ${transactionId || 'none'})`,
      metadata: { transactionId, slug: order.product.uniqueSlug },
    });

    if (order.status === 'paid') {
      logPaymentEvent('duplicate_skipped', {
        orderId: order.id,
        transactionRef: order.transactionReference,
        message: 'Callback: order already paid',
      });
      return NextResponse.redirect(new URL(`/payment/success?orderId=${order.id}`, request.url));
    }

    if (transactionId) {
      const verification = await verifyPayment(transactionId);

      if (verification.ok && verification.status === 'successful') {
        logPaymentEvent('verification_success', {
          orderId: order.id,
          transactionRef: order.transactionReference,
          message: `Payment verified (amount: ${verification.amountPaid} ${verification.currency})`,
          metadata: {
            amountPaid: verification.amountPaid,
            currency: verification.currency,
            flwRef: verification.flwRef,
          },
        });

        const { verifyAndProcessPayment } = await import('@/lib/payments');
        const seller = order.product.user;
        const processPayment = () =>
          verifyAndProcessPayment(order.id, transactionId, {
            sellerEmail: seller?.email ?? '',
            sellerName: seller?.name ?? 'Seller',
            productName: order.product.name,
            amountKobo: order.amount,
            buyerEmail: order.buyerEmail ?? undefined,
            orderId: order.id,
          });

        if (transactionId.startsWith('mock_tx_')) {
          await processPayment();
          return NextResponse.redirect(new URL(`/payment/success?orderId=${order.id}`, request.url));
        }

        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || '';
        if (baseUrl.includes('localhost') || baseUrl.includes('127.0.0.1')) {
          await processPayment();
          return NextResponse.redirect(new URL(`/payment/success?orderId=${order.id}`, request.url));
        }

        return NextResponse.redirect(
          new URL(`/payment/success?orderId=${order.id}&pending=true`, request.url)
        );
      }

      logPaymentEvent('verification_failed', {
        orderId: order.id,
        transactionRef: order.transactionReference,
        message: `Verification failed: ${!verification.ok ? 'API error' : 'status: ' + verification.status}`,
        metadata: { ok: verification.ok, status: 'status' in verification ? verification.status : undefined },
      });
    }

    return NextResponse.redirect(
      new URL(`/p/${order.product.uniqueSlug}?paid=false`, request.url)
    );
  } catch (err) {
    console.error('[callback] Error:', err);
    return NextResponse.redirect(new URL('/', request.url));
  }
}
