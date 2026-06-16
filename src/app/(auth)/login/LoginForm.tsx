'use client';

import { useState, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { login } from '@/lib/actions/auth';
import Link from 'next/link';
import { Eye, EyeOff } from 'lucide-react';
import styles from './page.module.css';

const initialState = { ok: true, errors: {} as Record<string, string[]> };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={styles.submit}>
      {pending ? 'Logging in...' : 'Log in'}
    </button>
  );
}

export function LoginForm() {
  const [state, formAction] = useFormState(login, initialState);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <Link href="/" className={styles.logo}>SellSnap</Link>
        <h1 className={styles.title}>Welcome back</h1>
        <p className={styles.subtitle}>Log in to your dashboard</p>
      </div>

      <form action={formAction} className={styles.form}>
        <label className={styles.field}>
          <span className={styles.label}>Email</span>
          <input
            name="email"
            type="email"
            required
            autoComplete="email"
            className={`${styles.input} ${state.errors?.email ? styles.inputError : ''}`}
            placeholder="you@example.com"
          />
          {state.errors?.email && (
            <span className={styles.errorText}>{state.errors.email[0]}</span>
          )}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Password</span>
            <div className={styles.inputWrapper}>
              <input
                ref={inputRef}
                name="password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                className={`${styles.input} ${state.errors?.password ? styles.inputError : ''}`}
                placeholder="Enter your password"
                value={passwordValue}
                onChange={e => setPasswordValue(e.target.value)}
              />
              {passwordValue.length > 0 && (
                <button
                  type="button"
                  className={styles.toggleBtn}
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => {
                    setShowPassword(prev => !prev);
                    requestAnimationFrame(() => inputRef.current?.focus());
                  }}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              )}
            </div>
          {state.errors?.password && (
            <span className={styles.errorText}>{state.errors.password[0]}</span>
          )}
        </label>

        <SubmitButton />
      </form>

      <p className={styles.footer}>
        Don&apos;t have an account?{' '}
        <Link href="/signup" className={styles.link}>Sign up</Link>
      </p>
    </div>
  );
}
