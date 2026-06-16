import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { initializePayment } from '@/lib/flutterwave';

export async function POST(request: NextRequest) {
  try {
    const { productId, buyerEmail, buyerName } = await request.json();

    if (!productId || !buyerEmail) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    const product = await db.product.findUnique({ where: { id: productId } });
    if (!product) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const txRef = crypto.randomUUID();

    const order = await db.order.create({
      data: {
        productId: product.id,
        buyerEmail,
        amount: product.price,
        status: 'pending',
        transactionReference: txRef,
      },
    });

    const redirectUrl = `${process.env.NEXT_PUBLIC_BASE_URL}/api/payments/callback?orderId=${order.id}`;

    const result = await initializePayment({
      txRef,
      amount: product.price,
      customerEmail: buyerEmail,
      customerName: buyerName ?? 'Buyer',
      productName: product.name,
      redirectUrl,
    });

    if (!result.ok) {
      await db.order.update({
        where: { id: order.id },
        data: { status: 'failed' },
      });
      return NextResponse.json({ error: result.error }, { status: 400 });
    }

    return NextResponse.json({ paymentLink: result.paymentLink, orderId: order.id });
  } catch (err) {
    console.error('[payments] Error initializing payment:', err);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
