'use client';

import { useRef, useState, useEffect } from 'react';
import { LogOut } from 'lucide-react';
import { logout } from '@/lib/actions/auth';
import styles from './ProfileMenu.module.css';

interface ProfileMenuProps {
  initials: string;
  displayName: string;
}

export default function ProfileMenu({ initials, displayName }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div className={styles.wrapper} ref={ref}>
      <button
        className={styles.trigger}
        onClick={() => setOpen(prev => !prev)}
        aria-label="Open profile menu"
      >
        <span className={styles.avatar}>{initials}</span>
        <span className={styles.name}>{displayName}</span>
      </button>

      {open && (
        <div className={styles.menu}>
          <form action={logout}>
            <button type="submit" className={styles.logoutBtn}>
              <LogOut size={16} />
              Log out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
