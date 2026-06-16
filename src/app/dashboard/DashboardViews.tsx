'use client';

import { useState, useRef, useEffect, useCallback, FormEvent } from 'react';
import Link from 'next/link';
import { Plus, Share2, TrendingUp, TrendingDown, Receipt, Camera, X, Pencil, Check, ArrowRight } from 'lucide-react';
import { formatNaira } from '@/lib/money';
import { useDashboardView } from './DashboardContext';
import { createProduct, getOrderDetail } from '@/lib/actions/dashboard';
import { checkSlug, createProductWithSlug } from '@/lib/actions/onboarding';
import { CopyLinkButton } from './products/CopyLinkButton';
import overviewStyles from './page.module.css';
import productsStyles from './products/page.module.css';
import ordersStyles from './orders/page.module.css';
import detailStyles from './orders/[id]/page.module.css';
import onboardingStyles from '../(onboarding)/onboarding/onboarding.module.css';

type SerializableOrder = {
  id: string; productId: string; buyerEmail: string | null; amount: number;
  status: string; transactionReference: string; createdAt: string;
  product: { id: string; name: string; price: number; uniqueSlug: string; imageUrl: string; description: string };
};

type SerializableProduct = {
  id: string; name: string; description: string; price: number;
  imageUrl: string; uniqueSlug: string; isPlaceholder: boolean; createdAt: string;
  _count: { orders: number };
};

type SerializableOrderDetail = SerializableOrder & {
  payments: { id: string; gatewayReference: string; status: string; paidAt: string }[];
};

interface DashboardViewsProps {
  sessionName: string;
  productCount: number;
  orderCount: number;
  totalRevenue: number;
  recentOrders: SerializableOrder[];
  firstProduct: { id: string; name: string; uniqueSlug: string; imageUrl: string; isPlaceholder: boolean } | null;
  allProducts: SerializableProduct[];
  allOrders: SerializableOrder[];
  productsLast7: number;
  productsPrev7: number;
  ordersLast7: number;
  ordersPrev7: number;
  revenueLast7: number;
  revenuePrev7: number;
}

export default function DashboardViews(props: DashboardViewsProps) {
  const { view, setView } = useDashboardView();
  const [selectedOrder, setSelectedOrder] = useState<SerializableOrderDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [orderFilter, setOrderFilter] = useState<'all' | 'paid' | 'pending' | 'failed'>('all');

  async function handleOrderClick(orderId: string) {
    setLoadingDetail(true);
    const detail = await getOrderDetail(orderId);
    if (detail) setSelectedOrder(detail);
    setView('orders-detail');
    setLoadingDetail(false);
  }

  return (
    <div>
      {view === 'overview' && (
        <OverviewView
          {...props}
          onNewProduct={() => setView('new-product')}
          onViewOrders={() => setView('orders')}
        />
      )}

      {view === 'products' && (
        <ProductsView
          products={props.allProducts}
          onNewProduct={() => setView('new-product')}
        />
      )}

      {view === 'orders' && (
        <OrdersView
          orders={props.allOrders}
          filter={orderFilter}
          onFilterChange={setOrderFilter}
          onOrderClick={handleOrderClick}
        />
      )}

      {view === 'orders-detail' && (
        <OrderDetailView
          order={selectedOrder}
          loading={loadingDetail}
          onBack={() => { setView('orders'); setSelectedOrder(null); }}
        />
      )}

      {view === 'new-product' && (
        <NewProductView onCreated={() => setView('products')} />
      )}
    </div>
  );
}

/* ── Overview ──────────────────────────────────────────────────── */

function pctChange(current: number, previous: number): { pct: string; up: boolean } | null {
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return { pct: '+100%', up: true };
  const change = ((current - previous) / previous) * 100;
  const sign = change >= 0 ? '+' : '';
  return { pct: `${sign}${change.toFixed(1)}%`, up: change >= 0 };
}

function OverviewView({
  sessionName, productCount, orderCount, totalRevenue,
  recentOrders, firstProduct, onNewProduct, onViewOrders,
  productsLast7, productsPrev7, ordersLast7, ordersPrev7, revenueLast7, revenuePrev7,
}: DashboardViewsProps & { onNewProduct: () => void; onViewOrders: () => void }) {
  const s = overviewStyles;

  function statusPill(status: string) {
    switch (status) {
      case 'paid': return { cls: s.pillPaid, label: 'Paid' };
      case 'pending': return { cls: s.pillPending, label: 'Pending' };
      case 'failed': return { cls: s.pillFailed, label: 'Failed' };
      default: return { cls: '', label: status };
    }
  }

  const productTrend = pctChange(productsLast7, productsPrev7);
  const orderTrend = pctChange(ordersLast7, ordersPrev7);
  const revenueTrend = pctChange(revenueLast7, revenuePrev7);

  const metrics = [
    { label: 'Products', value: String(productCount), trend: productTrend, subtitle: `${productsLast7} this week` },
    { label: 'Orders', value: String(orderCount), trend: orderTrend, subtitle: `${ordersLast7} this week` },
    { label: 'Revenue', value: formatNaira(totalRevenue), trend: revenueTrend, subtitle: `${formatNaira(revenueLast7)} this week` },
  ];

  return (
    <div>
      <div className={s.headerRow}>
        <div>
          <h1 className={s.pageTitle}>Dashboard</h1>
          <p className={s.pageGreeting}>Welcome back, {sessionName}</p>
        </div>
        <button onClick={onNewProduct} className={s.primaryBtn}>
          <Plus size={16} strokeWidth={1.5} />
          New product
        </button>
      </div>

      <div className={s.metrics}>
        {metrics.map((m) => (
          <div key={m.label} className={s.metricCard}>
            <div className={s.metricTop}>
              <span className={s.metricLabel}>{m.label}</span>
              {m.trend && (
                <span className={`${s.trend} ${m.trend.up ? s.trendUp : s.trendDown}`}>
                  {m.trend.up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                  {m.trend.pct}
                </span>
              )}
            </div>
            <span className={s.metricValue}>{m.value}</span>
            <span className={s.metricSub}>{m.subtitle}</span>
          </div>
        ))}
      </div>

      <section className={s.section}>
        <div className={s.sectionHeader}>
          <h2 className={s.sectionTitle}>Recent orders</h2>
          <button onClick={onViewOrders} className={s.viewAll}>View all</button>
        </div>

        {recentOrders.length === 0 ? (
          <div className={s.emptyState}>
            <div className={s.emptyIcon}>
              <Receipt size={20} strokeWidth={1.5} />
            </div>
            <p className={s.emptyTitle}>No orders yet</p>
            <p className={s.emptyDesc}>
              {firstProduct
                ? 'Share your product link to start receiving orders.'
                : 'Create a product and share your link to get started.'}
            </p>
            {firstProduct?.uniqueSlug && (
              <Link href={`/p/${firstProduct.uniqueSlug}`} className={s.emptyCta}>
                <Share2 size={14} strokeWidth={1.5} />
                Share your link
              </Link>
            )}
          </div>
        ) : (
          <div className={s.tableWrap}>
            <div className={s.table}>
              <div className={s.tHead}>
                <span>Product</span>
                <span>Amount</span>
                <span>Status</span>
                <span>Date</span>
              </div>
              {recentOrders.map((order) => {
                const pill = statusPill(order.status);
                return (
                  <div key={order.id} className={s.tRow}>
                    <span className={s.tProduct}>{order.product.name}</span>
                    <span className={s.tAmount}>{formatNaira(order.amount)}</span>
                    <span className={`${s.pill} ${pill.cls}`}>{pill.label}</span>
                    <span className={s.tDate}>{new Date(order.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

/* ── Products ──────────────────────────────────────────────────── */

function ProductsView({ products, onNewProduct }: { products: SerializableProduct[]; onNewProduct: () => void }) {
  const s = productsStyles;

  return (
    <div>
      <div className={s.header}>
        <h1 className={s.heading}>Products</h1>
        <button onClick={onNewProduct} className={s.createBtn}>
          New product
        </button>
      </div>

      {products.length === 0 ? (
        <div className={s.empty}>
          <p>You haven&apos;t created any products yet.</p>
          <button onClick={onNewProduct} className={s.emptyCta}>
            Create your first product
          </button>
        </div>
      ) : (
        <div className={s.grid}>
          {products.map((product) => (
            <div key={product.id} className={s.card}>
              <div className={s.imageWrap}>
                <img src={product.imageUrl} alt={product.name} className={s.image} />
              </div>
              <div className={s.cardBody}>
                <h3 className={s.productName}>{product.name}</h3>
                <p className={s.productPrice}>{formatNaira(product.price)}</p>
                <p className={s.productOrders}>{product._count.orders} order(s)</p>
                <div className={s.cardActions}>
                  <Link
                    href={`/p/${product.uniqueSlug}`}
                    className={s.viewLink}
                    target="_blank"
                  >
                    View page
                  </Link>
                  <CopyLinkButton url={`${window.location.origin}/p/${product.uniqueSlug}`} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Orders ────────────────────────────────────────────────────── */

function OrdersView({
  orders, filter, onFilterChange, onOrderClick,
}: {
  orders: SerializableOrder[];
  filter: string;
  onFilterChange: (f: 'all' | 'paid' | 'pending' | 'failed') => void;
  onOrderClick: (id: string) => void;
}) {
  const s = ordersStyles;

  const filtered = filter === 'all' ? orders : orders.filter((o) => o.status === filter);

  const filters = ['all', 'paid', 'pending', 'failed'] as const;

  return (
    <div>
      <h1 className={s.heading}>Orders</h1>

      <div className={s.filterRow}>
        {filters.map((f) => (
          <button
            key={f}
            onClick={() => onFilterChange(f)}
            className={`${s.filterBtn} ${filter === f ? s.filterActive : ''}`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className={s.empty}>No orders yet.</p>
      ) : (
        <div className={s.table}>
          <div className={s.tableHeader}>
            <span>Order ID</span>
            <span>Product</span>
            <span>Amount</span>
            <span>Status</span>
            <span>Date</span>
          </div>
          {filtered.map((order) => {
            const statusKey = `status${order.status.charAt(0).toUpperCase() + order.status.slice(1)}` as keyof typeof s;
            return (
              <button
                key={order.id}
                onClick={() => onOrderClick(order.id)}
                className={s.tableRow}
              >
                <span className={s.orderId}>{order.id.slice(0, 8)}...</span>
                <span>{order.product.name}</span>
                <span>{formatNaira(order.amount)}</span>
                <span className={s[statusKey] as string}>{order.status}</span>
                <span>{new Date(order.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Order Detail ───────────────────────────────────────────────── */

function OrderDetailView({
  order, loading, onBack,
}: {
  order: SerializableOrderDetail | null;
  loading: boolean;
  onBack: () => void;
}) {
  const s = detailStyles;

  if (loading) {
    return <p>Loading...</p>;
  }

  if (!order) {
    return <p>Order not found.</p>;
  }

  const statusKey = `status${order.status.charAt(0).toUpperCase() + order.status.slice(1)}` as keyof typeof s;

  return (
    <div>
      <button onClick={onBack} className={s.back}>
        &larr; Back to orders
      </button>

      <h1 className={s.heading}>Order details</h1>

      <div className={s.grid}>
        <div className={s.card}>
          <h2 className={s.cardTitle}>Order info</h2>
          <dl className={s.dl}>
            <dt>Order ID</dt>
            <dd>{order.id}</dd>
            <dt>Status</dt>
            <dd className={s[statusKey] as string}>{order.status}</dd>
            <dt>Amount</dt>
            <dd>{formatNaira(order.amount)}</dd>
            <dt>Buyer email</dt>
            <dd>{order.buyerEmail ?? 'Not provided'}</dd>
            <dt>Date</dt>
            <dd>{new Date(order.createdAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</dd>
          </dl>
        </div>

        <div className={s.card}>
          <h2 className={s.cardTitle}>Product</h2>
          <dl className={s.dl}>
            <dt>Name</dt>
            <dd>{order.product.name}</dd>
            <dt>Price</dt>
            <dd>{formatNaira(order.product.price)}</dd>
          </dl>
        </div>

        {order.payments.length > 0 && (
          <div className={s.card}>
            <h2 className={s.cardTitle}>Payment</h2>
            <dl className={s.dl}>
              <dt>Reference</dt>
              <dd>{order.payments[0].gatewayReference}</dd>
              <dt>Status</dt>
              <dd>{order.payments[0].status}</dd>
              <dt>Paid at</dt>
              <dd>{new Date(order.payments[0].paidAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</dd>
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── New Product (Onboarding-style) ────────────────────────────── */

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function numberToWords(num: number): string {
  if (num === 0) return '';
  function convertBelow1000(n: number): string {
    if (n === 0) return '';
    const h = Math.floor(n / 100);
    const r = n % 100;
    let s = '';
    if (h > 0) { s += ONES[h] + ' Hundred'; if (r > 0) s += ' and '; }
    if (r > 0) {
      if (r < 20) s += ONES[r];
      else { const t = Math.floor(r / 10); const o = r % 10; s += TENS[t]; if (o > 0) s += '-' + ONES[o]; }
    }
    return s;
  }
  const millions = Math.floor(num / 1000000);
  const thousands = Math.floor((num % 1000000) / 1000);
  const remainder = num % 1000;
  let result = '';
  if (millions > 0) result += convertBelow1000(millions) + ' Million';
  if (thousands > 0) { if (result) result += ' '; result += convertBelow1000(thousands) + ' Thousand'; }
  if (remainder > 0) { if (result) result += ' '; result += convertBelow1000(remainder); }
  return result;
}

function toSlug(text: string): string {
  return text.toLowerCase().replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || '';
}

function NewProductView({ onCreated }: { onCreated: () => void }) {
  const s = onboardingStyles;
  const [submitting, setSubmitting] = useState(false);

  const [productName, setProductName] = useState('');
  const [priceDisplay, setPriceDisplay] = useState('');
  const [priceRaw, setPriceRaw] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; price?: string; description?: string }>({});
  const [productDesc, setProductDesc] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoFileName, setPhotoFileName] = useState('');
  const [photoFileSize, setPhotoFileSize] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const descRef = useRef<HTMLTextAreaElement>(null);

  const autoSlug = toSlug(productName);
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugEditing, setSlugEditing] = useState(false);
  const [slugAvail, setSlugAvail] = useState<boolean | null>(null);
  const [slugChecking, setSlugChecking] = useState(false);
  const slugTimer = useRef<ReturnType<typeof setTimeout>>();
  const slugInputRef = useRef<HTMLInputElement>(null);

  const displaySlug = slugEdited ? slug : (autoSlug || '');

  function startSlugEdit() {
    setSlugEditing(true);
    setSlug(slugEdited ? slug : autoSlug);
    setTimeout(() => slugInputRef.current?.focus(), 50);
  }

  function finishSlugEdit() {
    setSlugEditing(false);
    const cleaned = toSlug(slug);
    if (cleaned && cleaned !== autoSlug) { setSlug(cleaned); setSlugEdited(true); }
    else if (cleaned === autoSlug || !cleaned) { setSlug(''); setSlugEdited(false); }
  }

  useEffect(() => {
    if (displaySlug.length >= 3 && !slugEditing) {
      setSlugChecking(true);
      slugTimer.current = setTimeout(async () => {
        const result = await checkSlug(displaySlug);
        setSlugAvail(result.available);
        setSlugChecking(false);
      }, 300);
    } else { setSlugAvail(null); setSlugChecking(false); }
    return () => clearTimeout(slugTimer.current);
  }, [displaySlug, slugEditing]);

  const handlePhoto = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return;
    setPhotoFile(file);
    setPhotoFileName(file.name);
    setPhotoFileSize(formatFileSize(file.size));
    const reader = new FileReader();
    reader.onload = (ev) => setPhotoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  function handleRemovePhoto() {
    setPhotoFile(null); setPhotoPreview(''); setPhotoFileName(''); setPhotoFileSize('');
    if (fileRef.current) fileRef.current.value = '';
  }

  function handlePriceChange(value: string) {
    const digits = value.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (digits === '') { setPriceDisplay(''); setPriceRaw(0); return; }
    const num = parseInt(digits, 10);
    setPriceRaw(num);
    setPriceDisplay(num.toLocaleString('en-US'));
  }

  async function uploadPhoto(): Promise<string> {
    if (!photoFile) return photoPreview;
    const formData = new FormData();
    formData.set('file', photoFile);
    const resp = await fetch('/api/upload', { method: 'POST', body: formData });
    const data = await resp.json();
    return data.url || photoPreview;
  }

  async function handleSubmit() {
    setSubmitting(true);
    const fd = new FormData();
    fd.set('name', productName || 'My Product');
    fd.set('description', productDesc || 'Check out my product!');
    fd.set('price', priceRaw > 0 ? String(priceRaw) : '50');
    fd.set('slug', displaySlug);
    const url = await uploadPhoto();
    fd.set('imageUrl', url);

    const result = await createProductWithSlug(fd);
    setSubmitting(false);
    if (result.ok) {
      onCreated();
    }
  }

  return (
    <div className={s.page} style={{ minHeight: 0, background: 'none' }}>
      <div className={s.main} style={{ paddingTop: 0 }}>
        <h1 className={s.question}>Create product</h1>
        <p className={s.microcopy}>Name it, set a price, and get your link in seconds.</p>

        {photoPreview ? (
          <div className={s.photoCard}>
            <div className={s.photoCardBody} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') fileRef.current?.click(); }}>
              <div className={s.photoThumb} style={{ backgroundImage: `url(${photoPreview})`, backgroundSize: 'cover', backgroundPosition: 'center' }} />
              <div className={s.photoInfo}>
                <span className={s.photoFileName}>{photoFileName}</span>
                <span className={s.photoFileSize}>{photoFileSize}</span>
              </div>
            </div>
            <button type="button" className={s.photoRemoveBtn} onClick={handleRemovePhoto} aria-label="Remove photo"><X size={14} /></button>
          </div>
        ) : (
          <div className={s.photoUpload} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') fileRef.current?.click(); }}>
            <div className={s.photoPlaceholder}>
              <Camera size={20} />
              <span className={s.photoText}>Add product photo</span>
              <span className={s.photoHint}>PNG or JPG, max 5MB</span>
            </div>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} style={{ display: 'none' }} />

        <label className={s.field}>
          <span className={s.label}>Product name</span>
          <input
            className={`${s.input} ${fieldErrors.name ? s.inputError : ''}`}
            value={productName}
            onChange={e => { setProductName(e.target.value); setFieldErrors(prev => ({ ...prev, name: undefined })); }}
            onBlur={e => { if (!e.target.value.trim()) setFieldErrors(prev => ({ ...prev, name: 'This field cannot be empty' })); }}
            placeholder="e.g. Custom beaded necklace"
            autoFocus
          />
          {fieldErrors.name && <span className={s.errorText}>{fieldErrors.name}</span>}
        </label>

        <label className={s.field}>
          <span className={s.label}>Price</span>
          <div className={s.inputWrapper}>
            <span className={s.nairaPrefix}>&#8358;</span>
            <input
              className={`${s.input} ${fieldErrors.price ? s.inputError : ''}`}
              type="text"
              inputMode="numeric"
              value={priceDisplay}
              onChange={e => { handlePriceChange(e.target.value); setFieldErrors(prev => ({ ...prev, price: undefined })); }}
              onBlur={() => { if (!priceDisplay) setFieldErrors(prev => ({ ...prev, price: 'This field cannot be empty' })); }}
              placeholder="2,500"
            />
          </div>
          {fieldErrors.price && <span className={s.errorText}>{fieldErrors.price}</span>}
          {!fieldErrors.price && priceRaw > 0 && (
            <div className={s.priceWords}>{numberToWords(priceRaw)} naira</div>
          )}
        </label>

        <div className={s.field}>
          <span className={s.label}>Description</span>
          <textarea
            ref={descRef}
            className={`${s.textarea} ${fieldErrors.description ? s.inputError : ''}`}
            value={productDesc}
            onChange={e => { if (e.target.value.length <= 280) { setProductDesc(e.target.value); setFieldErrors(prev => ({ ...prev, description: undefined })); } }}
            onInput={() => { const el = descRef.current; if (!el) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; }}
            onBlur={e => { if (!e.target.value.trim()) setFieldErrors(prev => ({ ...prev, description: 'This field cannot be empty' })); }}
            placeholder="Brief description of your product"
            maxLength={280}
          />
          {fieldErrors.description && <span className={s.errorText}>{fieldErrors.description}</span>}
          {!fieldErrors.description && <div className={s.charCounter}>{productDesc.length}/280</div>}
        </div>

        <div className={s.linkPreview}>
          <div className={s.linkPreviewRow}>
            <span className={s.linkPreviewBase}>sellsnap.link/</span>
            {slugEditing ? (
              <input ref={slugInputRef} className={s.linkPreviewInput} value={slug} onChange={e => setSlug(toSlug(e.target.value))} onBlur={finishSlugEdit} onKeyDown={e => { if (e.key === 'Enter') finishSlugEdit(); }} />
            ) : (
              <span className={s.linkPreviewSlug} onClick={startSlugEdit}>{displaySlug || 'your-product-name'}</span>
            )}
            <button type="button" onClick={slugEditing ? finishSlugEdit : startSlugEdit} className={s.linkPreviewEdit} aria-label="Edit slug"><Pencil size={14} /></button>
          </div>
          {displaySlug.length >= 3 && !slugEditing && (
            <div className={s.linkPreviewStatus}>
              {slugChecking && <span className={s.loadingText}>Checking...</span>}
              {!slugChecking && slugAvail && <span className={s.availAvailable}><Check size={14} /> Available</span>}
              {!slugChecking && slugAvail === false && <span className={s.availUnavailable}><X size={14} /> Taken</span>}
            </div>
          )}
        </div>
      </div>

      <div className={s.bottomBar} style={{ position: 'static', padding: '1rem 0' }}>
        <button type="button" onClick={handleSubmit} disabled={submitting || !productName.trim()} className={s.cta}>
          {submitting ? 'Creating...' : 'Create product'}
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
