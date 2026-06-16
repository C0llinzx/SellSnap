'use client';

import { LayoutDashboard, Package, Receipt } from 'lucide-react';
import { useDashboardView } from './DashboardContext';
import styles from './layout.module.css';

const links: { view: 'overview' | 'products' | 'orders'; label: string; icon: typeof LayoutDashboard }[] = [
  { view: 'overview', label: 'Overview', icon: LayoutDashboard },
  { view: 'products', label: 'Products', icon: Package },
  { view: 'orders', label: 'Orders', icon: Receipt },
];

export default function NavButtons() {
  const { view, setView } = useDashboardView();

  return (
    <nav className={styles.nav}>
      {links.map(({ view: v, label, icon: Icon }) => (
        <button
          key={v}
          onClick={() => setView(v)}
          className={`${styles.navLink} ${view === v ? styles.navLinkActive : ''}`}
        >
          <Icon size={16} strokeWidth={1.5} />
          {label}
        </button>
      ))}
    </nav>
  );
}
