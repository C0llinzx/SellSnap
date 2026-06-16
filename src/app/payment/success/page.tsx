import { notFound } from 'next/navigation';
import Link from 'next/link';
import { db } from '@/lib/db';
import { formatNaira } from '@/lib/money';
import { CheckCircle, Clock } from 'lucide-react';
import styles from './page.module.css';
import { PaymentPolling } from './PaymentPolling';

interface Props {
  searchParams: { orderId?: string; pending?: string };
}

export default async function PaymentSuccessPage({ searchParams }: Props) {
  const { orderId, pending } = searchParams;

  if (!orderId) {
    notFound();
  }

  const order = await db.order.findUnique({
    where: { id: orderId },
    include: {
      product: true,
      payments: { take: 1, orderBy: { paidAt: 'desc' } },
    },
  });

  if (!order) {
    notFound();
  }

  // Payment is still pending — waiting for webhook
  if (pending === 'true' && order.status === 'pending') {
    return (
      <main className={styles.page}>
        <div className={styles.card}>
          <div className={`${styles.iconWrap} ${styles.iconPending}`}>
            <Clock size={40} />
          </div>

          <h1 className={styles.heading}>Payment received</h1>
          <p className={styles.productName}>{order.product.name}</p>

          <div className={styles.details}>
            <div className={styles.row}>
              <span className={styles.label}>Total paid</span>
              <span className={styles.value}>{formatNaira(order.amount)}</span>
            </div>
            <div className={styles.row}>
              <span className={styles.label}>Transaction ref</span>
              <span className={styles.valueMono}>{order.transactionReference}</span>
            </div>
          </div>

          <p className={styles.message}>
            We&rsquo;re confirming your payment. This should only take a moment.
          </p>

          <PaymentPolling orderId={order.id} />

          <Link href="/" className={styles.btn}>
            Back to SellSnap
          </Link>
        </div>
      </main>
    );
  }

  // Payment failed or cancelled
  if (order.status !== 'paid') {
    notFound();
  }

  // Payment successful
  const payment = order.payments[0];
  const gatewayRef = payment?.gatewayReference ?? order.transactionReference;

  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <div className={styles.iconWrap}>
          <CheckCircle size={40} />
        </div>

        <h1 className={styles.heading}>Thank you for purchasing</h1>
        <p className={styles.productName}>{order.product.name}</p>

        <div className={styles.details}>
          <div className={styles.row}>
            <span className={styles.label}>Total paid</span>
            <span className={styles.value}>{formatNaira(order.amount)}</span>
          </div>
          <div className={styles.row}>
            <span className={styles.label}>Transaction ref</span>
            <span className={styles.valueMono}>{gatewayRef}</span>
          </div>
        </div>

        <p className={styles.message}>
          A receipt is being sent to your email. The seller will contact you shortly.
        </p>

        <Link href="/" className={styles.btn}>
          Back to SellSnap
        </Link>
      </div>
    </main>
  );
}
