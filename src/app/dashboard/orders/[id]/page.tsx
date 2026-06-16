import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { formatNaira } from '@/lib/money';
import styles from './page.module.css';

interface Props {
  params: { id: string };
}

export default async function OrderDetailPage({ params }: Props) {
  const session = await requireAuth();

  const order = await db.order.findUnique({
    where: { id: params.id },
    include: {
      product: true,
      payments: true,
    },
  });

  if (!order || order.product.userId !== session.userId) {
    notFound();
  }

  return (
    <div>
      <Link href="/dashboard/orders" className={styles.back}>
        &larr; Back to orders
      </Link>

      <h1 className={styles.heading}>Order details</h1>

      <div className={styles.grid}>
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Order info</h2>
          <dl className={styles.dl}>
            <dt>Order ID</dt>
            <dd>{order.id}</dd>
            <dt>Status</dt>
            <dd className={styles[`status${order.status.charAt(0).toUpperCase() + order.status.slice(1)}`]}>
              {order.status}
            </dd>
            <dt>Amount</dt>
            <dd>{formatNaira(order.amount)}</dd>
            <dt>Buyer email</dt>
            <dd>{order.buyerEmail ?? 'Not provided'}</dd>
            <dt>Date</dt>
            <dd>{new Date(order.createdAt).toLocaleString()}</dd>
          </dl>
        </div>

        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Product</h2>
          <dl className={styles.dl}>
            <dt>Name</dt>
            <dd>{order.product.name}</dd>
            <dt>Price</dt>
            <dd>{formatNaira(order.product.price)}</dd>
          </dl>
        </div>

        {order.payments.length > 0 && (
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Payment</h2>
            <dl className={styles.dl}>
              <dt>Reference</dt>
              <dd>{order.payments[0].gatewayReference}</dd>
              <dt>Status</dt>
              <dd>{order.payments[0].status}</dd>
              <dt>Paid at</dt>
              <dd>{new Date(order.payments[0].paidAt).toLocaleString()}</dd>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}
