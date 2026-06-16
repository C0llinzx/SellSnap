import { requireAuth } from '@/lib/auth';
import { db } from '@/lib/db';
import DashboardViews from './DashboardViews';

export default async function DashboardPage() {
  const session = await requireAuth();
  const now = new Date();
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000);

  const [
    productCount,
    orderCount,
    revenueResult,
    recentOrders,
    firstProduct,
    allProducts,
    allOrders,
    productsLast7,
    productsPrev7,
    ordersLast7,
    ordersPrev7,
    revenueLast7,
    revenuePrev7,
  ] = await Promise.all([
    db.product.count({ where: { userId: session.userId } }),
    db.order.count({ where: { product: { userId: session.userId } } }),
    db.order.aggregate({
      where: { product: { userId: session.userId }, status: 'paid' },
      _sum: { amount: true },
    }),
    db.order.findMany({
      where: { product: { userId: session.userId } },
      include: { product: true },
      orderBy: { createdAt: 'desc' },
      take: 5,
    }),
    db.product.findFirst({
      where: { userId: session.userId },
      orderBy: { createdAt: 'desc' },
      select: { id: true, isPlaceholder: true, imageUrl: true, uniqueSlug: true, name: true },
    }),
    db.product.findMany({
      where: { userId: session.userId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { orders: true } } },
    }),
    db.order.findMany({
      where: { product: { userId: session.userId } },
      include: { product: true },
      orderBy: { createdAt: 'desc' },
    }),
    db.product.count({
      where: { userId: session.userId, createdAt: { gte: sevenDaysAgo } },
    }),
    db.product.count({
      where: { userId: session.userId, createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } },
    }),
    db.order.count({
      where: { product: { userId: session.userId }, createdAt: { gte: sevenDaysAgo } },
    }),
    db.order.count({
      where: { product: { userId: session.userId }, createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } },
    }),
    db.order.aggregate({
      where: { product: { userId: session.userId }, status: 'paid', createdAt: { gte: sevenDaysAgo } },
      _sum: { amount: true },
    }),
    db.order.aggregate({
      where: { product: { userId: session.userId }, status: 'paid', createdAt: { gte: fourteenDaysAgo, lt: sevenDaysAgo } },
      _sum: { amount: true },
    }),
  ]);

  const totalRevenue = revenueResult._sum.amount || 0;

  return (
    <DashboardViews
      sessionName={session.name ?? ''}
      productCount={productCount}
      orderCount={orderCount}
      totalRevenue={totalRevenue}
      recentOrders={JSON.parse(JSON.stringify(recentOrders))}
      firstProduct={firstProduct ? JSON.parse(JSON.stringify(firstProduct)) : null}
      allProducts={JSON.parse(JSON.stringify(allProducts))}
      allOrders={JSON.parse(JSON.stringify(allOrders))}
      productsLast7={productsLast7}
      productsPrev7={productsPrev7}
      ordersLast7={ordersLast7}
      ordersPrev7={ordersPrev7}
      revenueLast7={revenueLast7._sum.amount || 0}
      revenuePrev7={revenuePrev7._sum.amount || 0}
    />
  );
}
