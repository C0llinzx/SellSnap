import { db } from '@/lib/db';
import { verifyPayment } from '@/lib/flutterwave';
import { sendOrderNotification, sendBuyerReceipt, sendPaymentFailedSeller, sendPaymentFailedBuyer } from '@/lib/email';
import { toMinorUnits } from '@/lib/money';
import { logPaymentEvent } from '@/lib/paymentLog';

interface NotificationData {
  sellerEmail: string;
  sellerName: string;
  productName: string;
  amountKobo: number;
  buyerEmail?: string;
  orderId: string;
}

/**
 * Verify a payment via Flutterwave API and, if successful, mark the order
 * as paid in the database.
 *
 * Enforces amount integrity — the buyer must have paid
 * at least the expected price (in kobo).
 */
export async function verifyAndProcessPayment(
  orderId: string,
  transactionId: string,
  notification?: NotificationData
) {
  const verification = await verifyPayment(transactionId);

  if (!verification.ok) {
    await db.order.update({
      where: { id: orderId },
      data: { status: 'failed' },
    });
    logPaymentEvent('verification_failed', {
      orderId,
      message: `Verify API error: ${verification.error}`,
      metadata: { error: verification.error, transactionId },
    });
    notifyPaymentFailed(notification, verification.error);
    return { success: false as const, error: verification.error };
  }

  if (verification.status !== 'successful') {
    await db.order.update({
      where: { id: orderId },
      data: { status: 'failed' },
    });
    logPaymentEvent('verification_failed', {
      orderId,
      message: `Payment not successful: ${verification.status}`,
      metadata: { status: verification.status, transactionId },
    });
    notifyPaymentFailed(notification, `Payment status: ${verification.status}`);
    return { success: false as const, error: `Payment status: ${verification.status}` };
  }

  // Get the expected amount from the order (in kobo)
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { amount: true, transactionReference: true },
  });

  if (!order) {
    logPaymentEvent('order_not_found', {
      orderId,
      message: 'Order not found during amount check',
    });
    return { success: false as const, error: 'Order not found' };
  }

  // Flutterwave returns amount in naira. Convert to kobo for comparison.
  const amountPaidKobo = toMinorUnits(verification.amountPaid);

  if (amountPaidKobo < order.amount) {
    await db.order.update({
      where: { id: orderId },
      data: { status: 'failed' },
    });
    logPaymentEvent('amount_mismatch', {
      orderId,
      transactionRef: order.transactionReference,
      message: `Expected >= ${order.amount} kobo, got ${amountPaidKobo} kobo`,
      metadata: { expected: order.amount, received: amountPaidKobo, transactionId },
    });
    notifyPaymentFailed(
      notification,
      `Paid ${amountPaidKobo} kobo instead of ${order.amount} kobo`
    );
    return {
      success: false as const,
      error: `Payment amount (${amountPaidKobo} kobo) is less than the product price (${order.amount} kobo)`,
    };
  }

  // Mark order as paid + create payment record atomically
  await db.$transaction([
    db.order.update({
      where: { id: orderId },
      data: { status: 'paid' },
    }),
    db.payment.create({
      data: {
        orderId,
        gatewayReference: verification.flwRef,
        status: 'successful',
        paidAt: new Date(),
      },
    }),
  ]);

  logPaymentEvent('payment_processed', {
    orderId,
    transactionRef: order.transactionReference,
    message: `Payment processed (${amountPaidKobo} kobo)`,
    metadata: {
      amountKobo: amountPaidKobo,
      gatewayRef: verification.flwRef,
      currency: verification.currency,
    },
  });

  // Notify seller and buyer (non-blocking)
  if (notification) {
    sendOrderNotification(notification).catch((err) => {
      console.error('[payments] Notification error:', err);
    });

    if (notification.buyerEmail) {
      sendBuyerReceipt({
        buyerEmail: notification.buyerEmail,
        productName: notification.productName,
        amountKobo: notification.amountKobo,
        orderId: notification.orderId,
      }).catch((err) => {
        console.error('[payments] Buyer receipt error:', err);
      });
    }
  }

  return { success: true as const };
}

/**
 * Send payment failure notifications to seller and buyer (non-blocking).
 */
function notifyPaymentFailed(notification: NotificationData | undefined, reason: string) {
  if (!notification) return;

  sendPaymentFailedSeller({
    sellerEmail: notification.sellerEmail,
    sellerName: notification.sellerName,
    productName: notification.productName,
    amountKobo: notification.amountKobo,
    buyerEmail: notification.buyerEmail,
    reason,
  }).catch((err) => {
    console.error('[payments] Failed seller notification error:', err);
  });

  if (notification.buyerEmail) {
    sendPaymentFailedBuyer({
      buyerEmail: notification.buyerEmail,
      productName: notification.productName,
      amountKobo: notification.amountKobo,
    }).catch((err) => {
      console.error('[payments] Failed buyer notification error:', err);
    });
  }
}

/**
 * Check the current status of an order.
 * Used by the success page to poll for webhook processing.
 */
export async function getOrderPaymentStatus(orderId: string) {
  const order = await db.order.findUnique({
    where: { id: orderId },
    select: { status: true, transactionReference: true },
  });
  return order;
}
