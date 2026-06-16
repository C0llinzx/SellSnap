import { db } from '@/lib/db';

type PaymentEvent =
  | 'init'
  | 'callback_received'
  | 'webhook_received'
  | 'verification_success'
  | 'verification_failed'
  | 'amount_mismatch'
  | 'payment_processed'
  | 'duplicate_skipped'
  | 'order_not_found'
  | 'init_failed'
  | 'callback_redirected';

/**
 * Append an entry to the payment_logs table.
 * Non-blocking — logs are fire-and-forget to never delay payment processing.
 */
export function logPaymentEvent(
  event: PaymentEvent,
  opts: {
    orderId?: string;
    transactionRef?: string;
    message: string;
    metadata?: Record<string, unknown>;
  }
) {
  db.paymentLog
    .create({
      data: {
        orderId: opts.orderId ?? null,
        transactionRef: opts.transactionRef ?? null,
        event,
        message: opts.message,
        metadata: opts.metadata ? JSON.stringify(opts.metadata) : null,
      },
    })
    .catch((err) => {
      console.error('[paymentLog] Failed to write log:', err);
    });
}
