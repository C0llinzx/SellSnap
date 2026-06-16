import Link from 'next/link';
import { db } from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { formatNaira } from '@/lib/money';
import { CopyLinkButton } from './CopyLinkButton';
import styles from './page.module.css';

export default async function ProductsPage() {
  const session = await requireAuth();

  const products = await db.product.findMany({
    where: { userId: session.userId },
    orderBy: { createdAt: 'desc' },
    include: { _count: { select: { orders: true } } },
  });

  return (
    <div>
      <div className={styles.header}>
        <h1 className={styles.heading}>Products</h1>
        <Link href="/dashboard/products/new" className={styles.createBtn}>
          New product
        </Link>
      </div>

      {products.length === 0 ? (
        <div className={styles.empty}>
          <p>You haven&apos;t created any products yet.</p>
          <Link href="/dashboard/products/new" className={styles.emptyCta}>
            Create your first product
          </Link>
        </div>
      ) : (
        <div className={styles.grid}>
          {products.map((product) => (
            <div key={product.id} className={styles.card}>
              <div className={styles.imageWrap}>
                <img src={product.imageUrl} alt={product.name} className={styles.image} />
              </div>
              <div className={styles.cardBody}>
                <h3 className={styles.productName}>{product.name}</h3>
                <p className={styles.productPrice}>{formatNaira(product.price)}</p>
                <p className={styles.productOrders}>{product._count.orders} order(s)</p>
                <div className={styles.cardActions}>
                  <Link
                    href={`/p/${product.uniqueSlug}`}
                    className={styles.viewLink}
                    target="_blank"
                  >
                    View page
                  </Link>
                  <CopyLinkButton url={`${process.env.NEXT_PUBLIC_BASE_URL}/p/${product.uniqueSlug}`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
