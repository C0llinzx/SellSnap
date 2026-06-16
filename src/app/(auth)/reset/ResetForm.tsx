'use client';

import { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useFormState, useFormStatus } from 'react-dom';
import { resetPassword } from '@/lib/actions/auth';
import Link from 'next/link';
import styles from '../login/page.module.css';

const initialState = { ok: true, errors: {} as Record<string, string[]> };

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={styles.submit}>
      {pending ? 'Resetting...' : 'Reset password'}
    </button>
  );
}

function ResetFormInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [state, action] = useFormState(resetPassword, initialState);
  const [passwordDone, setPasswordDone] = useState(false);
  const [passwordReqsMet, setPasswordReqsMet] = useState({ length: false, uppercase: false, lowercase: false, number: false });
  const [passwordTouched, setPasswordTouched] = useState(false);

  if (!token) {
    return (
      <div className={styles.card}>
        <div className={styles.header}>
          <Link href="/" className={styles.logo}>SellSnap</Link>
          <h1 className={styles.title}>Invalid link</h1>
          <p className={styles.subtitle}>This reset link is missing or invalid.</p>
        </div>
        <Link href="/auth" className={styles.backLink}>Back to log in</Link>
      </div>
    );
  }

  return (
    <div className={styles.card}>
      <div className={styles.header}>
        <Link href="/" className={styles.logo}>SellSnap</Link>
        <h1 className={styles.title}>Set new password</h1>
        <p className={styles.subtitle}>Enter your new password below.</p>
      </div>
      <form action={action} className={styles.form}>
        <input type="hidden" name="token" value={token} />
        <label className={styles.field}>
          <span className={styles.label}>New password</span>
          <input
            name="password"
            type="password"
            required
            autoFocus
            autoComplete="new-password"
            className={`${styles.input} ${state.errors?.password || state.errors?.token ? styles.inputError : ''}`}
            style={passwordDone ? { background: 'var(--color-inverse-on-surface)' } : undefined}
            placeholder="At least 8 characters"
            onChange={(e) => {
              const val = e.currentTarget.value;
              const reqs = {
                length: val.length >= 8,
                uppercase: /[A-Z]/.test(val),
                lowercase: /[a-z]/.test(val),
                number: /[0-9]/.test(val),
              };
              setPasswordReqsMet(reqs);
              if (!passwordTouched) setPasswordTouched(true);
              if (reqs.length && reqs.uppercase && reqs.lowercase && reqs.number) setPasswordDone(true);
            }}
            onBlur={(e) => {
              const val = e.currentTarget.value;
              const reqs = {
                length: val.length >= 8,
                uppercase: /[A-Z]/.test(val),
                lowercase: /[a-z]/.test(val),
                number: /[0-9]/.test(val),
              };
              setPasswordReqsMet(reqs);
              if (!passwordTouched) setPasswordTouched(true);
              if (reqs.length && reqs.uppercase && reqs.lowercase && reqs.number) setPasswordDone(true);
            }}
          />
          {passwordTouched && !passwordDone && (
            <ul className={styles.reqList}>
              {!passwordReqsMet.uppercase && <li className={styles.reqItem}>Password must contain one uppercase letter</li>}
              {passwordReqsMet.uppercase && !passwordReqsMet.lowercase && <li className={styles.reqItem}>Password must contain one lowercase letter</li>}
              {passwordReqsMet.uppercase && passwordReqsMet.lowercase && !passwordReqsMet.number && <li className={styles.reqItem}>Password must contain one number</li>}
              {passwordReqsMet.uppercase && passwordReqsMet.lowercase && passwordReqsMet.number && !passwordReqsMet.length && <li className={styles.reqItem}>Password must contain at least 8 characters</li>}
            </ul>
          )}
          {state.errors?.password && <span className={styles.errorText}>{state.errors.password[0]}</span>}
          {state.errors?.token && <span className={styles.errorText}>{state.errors.token[0]}</span>}
        </label>
        <SubmitButton />
      </form>
    </div>
  );
}

export default function ResetForm() {
  return (
    <Suspense fallback={null}>
      <ResetFormInner />
    </Suspense>
  );
}
