import type { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { formatNaira } from '@/lib/money';
import styles from './page.module.css';

type OrderWithProduct = Prisma.OrderGetPayload<{ include: { product: true } }>;

export default async function OrdersPage() {
  const session = await requireAuth();

  const orders: OrderWithProduct[] = await db.order.findMany({
    where: { product: { userId: session.userId } },
    include: { product: true },
    orderBy: { createdAt: 'desc' },
  });

  return (
    <div>
      <h1 className={styles.heading}>Orders</h1>

      {orders.length === 0 ? (
        <p className={styles.empty}>No orders yet.</p>
      ) : (
        <div className={styles.table}>
          <div className={styles.tableHeader}>
            <span>Order ID</span>
            <span>Product</span>
            <span>Amount</span>
            <span>Status</span>
            <span>Date</span>
          </div>
          {orders.map((order) => (
            <div key={order.id} className={styles.tableRow}>
              <span className={styles.orderId}>{order.id.slice(0, 8)}...</span>
              <span>{order.product.name}</span>
              <span>{formatNaira(order.amount)}</span>
              <span className={styles[`status${order.status.charAt(0).toUpperCase() + order.status.slice(1)}`]}>
                {order.status}
              </span>
              <span>{new Date(order.createdAt).toLocaleDateString()}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
