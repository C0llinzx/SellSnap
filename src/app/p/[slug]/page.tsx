import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { formatNaira } from '@/lib/money';
import { CheckoutForm } from './CheckoutForm';
import styles from './page.module.css';
import type { Metadata } from 'next';
import { ShieldCheck, Lock, AlertCircle } from 'lucide-react';

interface Props {
  params: { slug: string };
  searchParams: { [key: string]: string | string[] | undefined };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  let product = await db.product.findUnique({ where: { uniqueSlug: params.slug } });
  if (!product) {
    const user = await db.user.findUnique({ where: { username: params.slug } });
    if (user) {
      product = await db.product.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });
    }
  }
  if (!product) return { title: 'Product not found' };

  return {
    title: product.name,
    description: product.description,
    openGraph: {
      title: product.name,
      description: product.description,
      images: [product.imageUrl],
    },
  };
}

function getInitials(name: string) {
  return name
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default async function ProductPage({ params, searchParams }: Props) {
  let product = await db.product.findUnique({ where: { uniqueSlug: params.slug } });
  let seller = null;

  if (!product) {
    const user = await db.user.findUnique({ where: { username: params.slug } });
    if (user) {
      product = await db.product.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
      });
      seller = user;
    }
  } else {
    seller = await db.user.findUnique({ where: { id: product.userId } });
  }

  if (!product) {
    notFound();
  }

  const sellerName = seller?.businessName || seller?.name || 'Seller';
  const initials = getInitials(sellerName);
  const paid = searchParams.paid as string | undefined;

  return (
    <main className={styles.page}>
      {paid === 'true' && (
        <div className={`${styles.banner} ${styles.bannerSuccess}`}>
          <ShieldCheck size={16} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
          Payment successful! The seller has been notified.
        </div>
      )}
      {paid === 'false' && (
        <div className={`${styles.banner} ${styles.bannerError}`}>
          <AlertCircle size={16} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
          Payment was not completed. Try again below.
        </div>
      )}

      {/* Mobile layout */}
      <div className={`${styles.content} ${styles.mobileOnly}`}>
        <div className={styles.mobileLayout}>
          <header className={styles.header}>
            <div className={styles.headerLeft}>
              <div className={styles.sellerAvatar}>{initials}</div>
              <div className={styles.sellerInfo}>
                <span className={styles.sellerName}>{sellerName}</span>
                <span className={styles.secureBadge}>
                  <Lock size={11} />
                  Secure checkout
                </span>
              </div>
            </div>
          </header>

          <div className={styles.hero}>
            <div className={styles.imageWrap}>
              <img src={product.imageUrl} alt={product.name} className={styles.image} />
            </div>
          </div>

          <div className={styles.middle}>
            <h1 className={styles.productName}>{product.name}</h1>
            <div className={styles.productPrice}>{formatNaira(product.price)}</div>

            <CheckoutForm slug={product.uniqueSlug} description={product.description} />
          </div>
        </div>

        <div className={styles.attribution}>
          Powered by <a href="/">Sellsnap</a>
        </div>
      </div>

      {/* Desktop layout */}
      <div className={styles.desktopOnly}>
        <div className={styles.desktopLayout}>
          <div className={styles.desktopLeft}>
            <div className={styles.desktopImageWrap}>
              <img src={product.imageUrl} alt={product.name} className={styles.desktopImage} />
            </div>
          </div>

          <div className={styles.desktopRight}>
            <header className={styles.header}>
              <div className={styles.headerLeft}>
                <div className={styles.sellerAvatar}>{initials}</div>
                <div className={styles.sellerInfo}>
                  <span className={styles.sellerName}>{sellerName}</span>
                  <span className={styles.secureBadge}>
                    <Lock size={11} />
                    Secure checkout
                  </span>
                </div>
              </div>
            </header>

            <div className={styles.middle}>
              <h1 className={styles.productName}>{product.name}</h1>
              <div className={styles.productPrice}>{formatNaira(product.price)}</div>

              <CheckoutForm slug={product.uniqueSlug} description={product.description} />
            </div>
          </div>
        </div>

        <div className={styles.attribution}>
          Powered by <a href="/">Sellsnap</a>
        </div>
      </div>
    </main>
  );
}

function UnavailableState() {
  return (
    <div className={styles.unavailable}>
      <div className={styles.unavailableIcon}>
        <Lock size={22} />
      </div>
      <h2 className={styles.unavailableTitle}>Checkout is not available yet</h2>
      <p className={styles.unavailableText}>
        This seller is still setting up payments. Please check back later.
      </p>
    </div>
  );
}
