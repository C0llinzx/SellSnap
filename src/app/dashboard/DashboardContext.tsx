'use client';

import { createContext, useContext, useState, ReactNode } from 'react';

export type View = 'overview' | 'products' | 'orders' | 'orders-detail' | 'new-product';

interface DashboardContextValue {
  view: View;
  setView: (v: View) => void;
}

const DashboardContext = createContext<DashboardContextValue | null>(null);

export function DashboardProvider({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>('overview');
  return (
    <DashboardContext.Provider value={{ view, setView }}>
      {children}
    </DashboardContext.Provider>
  );
}

export function useDashboardView() {
  const ctx = useContext(DashboardContext);
  if (!ctx) throw new Error('useDashboardView must be used within DashboardProvider');
  return ctx;
}
