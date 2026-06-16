import Link from 'next/link';
import { requireAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import OnboardingWidget from './OnboardingWidget';
import ProfileMenu from './ProfileMenu';
import NavButtons from './NavButtons';
import { DashboardProvider } from './DashboardContext';
import styles from './layout.module.css';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await requireAuth();
  const displayName = session.businessName || session.name || 'User';
  const initials = displayName
    .split(' ')
    .map((n: string) => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);

  const [user, firstProduct, orderCount] = await Promise.all([
    db.user.findUnique({
      where: { id: session.userId },
      select: { onboardingCompleted: true, onboardingStep: true, subaccountId: true },
    }),
    db.product.findFirst({
      where: { userId: session.userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, isPlaceholder: true, imageUrl: true, uniqueSlug: true, name: true },
    }),
    db.order.count({ where: { product: { userId: session.userId } } }),
  ]);

  const hasBank = !!user?.subaccountId;

  const checklistItems = [
    {
      label: 'Connect your bank account',
      done: hasBank,
      link: '/dashboard/bank' as const,
    },
    {
      label: 'Add product details',
      done: firstProduct ? !firstProduct.isPlaceholder && firstProduct.imageUrl !== '/placeholder-product.svg' : false,
      link: firstProduct && firstProduct.isPlaceholder ? '/dashboard/products/new' as const : '/dashboard/products' as const,
    },
    {
      label: 'Share your link',
      done: orderCount > 0,
      link: firstProduct ? `/p/${firstProduct.uniqueSlug}` as const : null,
    },
    {
      label: 'Customize your page',
      done: false,
      link: null,
    },
  ];

  const completedCount = checklistItems.filter(i => i.done).length;

  return (
    <DashboardProvider>
      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <Link href="/dashboard" className={styles.logo}>SellSnap</Link>

          <span className={styles.navSection}>Platform</span>
          <NavButtons />

          <div className={styles.spacer} />

          <div className={styles.userSection}>
            <ProfileMenu initials={initials} displayName={displayName} />
          </div>
        </aside>

        <main className={styles.main}>
          {children}
          <OnboardingWidget
            items={checklistItems}
            completedCount={completedCount}
            totalCount={checklistItems.length}
          />
        </main>
      </div>
    </DashboardProvider>
  );
}
