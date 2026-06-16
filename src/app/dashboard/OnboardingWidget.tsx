'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Check, ChevronDown, X, ListChecks } from 'lucide-react';
import styles from './OnboardingWidget.module.css';

interface ChecklistItem {
  label: string;
  done: boolean;
  link: string | null;
}

interface Props {
  items: ChecklistItem[];
  completedCount: number;
  totalCount: number;
}

export default function OnboardingWidget({ items, completedCount, totalCount }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && expanded) {
      setExpanded(false);
    }
  }, [expanded]);

  const remaining = totalCount - completedCount;
  const allDone = completedCount === totalCount;
  const progressPct = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  if (dismissed) return null;

  return (
    <div className={styles.wrapper} onKeyDown={handleKeyDown}>
      {/* Expanded panel */}
      <div
        className={`${styles.panel} ${expanded ? styles.panelVisible : ''}`}
        style={reducedMotion && !expanded ? { display: 'none' } : undefined}
        aria-hidden={!expanded}
      >
        <div className={styles.panelInner}>
          {/* Header */}
          <div className={styles.header}>
            <div>
              <h3 className={styles.title}>
                {allDone ? 'All set' : 'Get your first sale'}
              </h3>
              <span className={styles.progressLabel}>
                {allDone ? 'Complete' : `${completedCount} of ${totalCount}`}
              </span>
            </div>
            <button
              type="button"
              className={styles.collapseBtn}
              onClick={() => setExpanded(false)}
              aria-label="Collapse"
            >
              <ChevronDown size={16} strokeWidth={1.5} />
            </button>
          </div>

          {/* Progress bar */}
          <div className={styles.progressTrack}>
            <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </div>

          {/* Step list */}
          <ul className={styles.stepList}>
            {items.map((item) => {
              const isNext = !item.done && !items.slice(0, items.indexOf(item)).some(i => !i.done);
              return (
                <li key={item.label} className={styles.stepRow}>
                  <div className={`${styles.stepIcon} ${item.done ? styles.stepIconDone : ''}`}>
                    {item.done ? <Check size={12} strokeWidth={2} /> : <div className={styles.stepCircle} />}
                  </div>
                  <div className={styles.stepContent}>
                    {item.done ? (
                      <span className={styles.stepLabelDone}>{item.label}</span>
                    ) : item.link ? (
                      <Link
                        href={item.link}
                        className={`${styles.stepLink} ${isNext ? styles.stepLinkNext : ''}`}
                        onClick={() => setExpanded(false)}
                      >
                        {item.label}
                      </Link>
                    ) : (
                      <span className={styles.stepLabel}>{item.label}</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Done footer */}
          {allDone && (
            <div className={styles.doneFooter}>
              <button
                type="button"
                className={styles.dismissBtn}
                onClick={() => setDismissed(true)}
              >
                <X size={12} strokeWidth={1.5} />
                Dismiss
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Collapsed pill */}
      {!expanded && (
        <button
          type="button"
          className={styles.pill}
          onClick={() => setExpanded(true)}
          aria-expanded={false}
          aria-label="Open onboarding checklist"
        >
          <ListChecks size={16} strokeWidth={1.5} />
          <span className={styles.pillLabel}>Get your first sale</span>
          {remaining > 0 && (
            <span className={styles.pillBadge}>{remaining}</span>
          )}
        </button>
      )}
    </div>
  );
}
