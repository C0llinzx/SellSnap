'use client';

import { useState, useEffect, useRef } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { login, signup, forgotPassword } from '@/lib/actions/auth';
import Link from 'next/link';
import { ArrowRight, X, Eye, EyeOff } from 'lucide-react';
import styles from '../login/page.module.css';

const initialState = { ok: true, errors: {} as Record<string, string[]> };
const forgotInitialState = { ok: true, message: '', errors: {} as Record<string, string[]> };

type Page = 'signup' | 'login' | 'forgot';

function SubmitButton({ label, pendingLabel }: { label: string; pendingLabel: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={styles.submit}>
      {pending ? pendingLabel : label}
    </button>
  );
}

export function AuthForm() {
  const [page, setPage] = useState<Page>('signup');
  const [step, setStep] = useState(1);
  const [showPassword, setShowPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState('');
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const [step1Errors, setStep1Errors] = useState<{ name?: string; email?: string }>({});
  const [step2Errors, setStep2Errors] = useState<{ businessName?: string; password?: string }>({});
  const [nameValue, setNameValue] = useState('');
  const [emailValue, setEmailValue] = useState('');
  const [nameDone, setNameDone] = useState(false);
  const [emailDone, setEmailDone] = useState(false);
  const [businessNameDone, setBusinessNameDone] = useState(false);
  const [passwordDone, setPasswordDone] = useState(false);
  const [passwordReqsMet, setPasswordReqsMet] = useState({ length: false, uppercase: false, lowercase: false, number: false });
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [signupState, signupAction] = useFormState(signup, initialState);
  const [loginState, loginAction] = useFormState(login, initialState);
  const [forgotState, forgotAction] = useFormState(forgotPassword, forgotInitialState);

  const [loginErrors, setLoginErrors] = useState<{ email?: string; password?: string }>({});
  const [loginServerError, setLoginServerError] = useState<string | null>(null);

  useEffect(() => {
    if (loginState?.errors) {
      const messages = Object.values(loginState.errors).flat().filter(Boolean);
      setLoginServerError(messages.length ? messages.join('. ') : null);
    }
  }, [loginState]);

  function handleContinue(e: React.MouseEvent<HTMLButtonElement>) {
    const form = (e.currentTarget as HTMLButtonElement).form!;
    const name = (form.elements.namedItem('name') as HTMLInputElement)?.value.trim();
    const email = (form.elements.namedItem('email') as HTMLInputElement)?.value.trim();
    const errors: { name?: string; email?: string } = {};
    if (!name) errors.name = 'Field cannot be empty';
    else if (name.length < 2) errors.name = 'Must be at least 2 characters';
    if (!email) errors.email = 'Field cannot be empty';
    setStep1Errors(errors);
    if (Object.keys(errors).length === 0) setStep(2);
  }

  const hasEmailError = !!step1Errors.email;

  return (
    <div style={{ position: 'relative' }}>
      {loginServerError && page === 'login' && (
        <div className={styles.errorBox} role="alert" aria-live="polite">
          <span>{loginServerError}</span>
          <button type="button" onClick={() => setLoginServerError(null)} className={styles.errorClose} aria-label="Dismiss">
            <X size={18} />
          </button>
        </div>
      )}
      <div className={styles.page}>
        <div className={styles.orb1} aria-hidden="true" />
        <div className={styles.orb2} aria-hidden="true" />
        <div className={styles.card}>
          <div className={styles.header}>
            <Link href="/" className={styles.logo}>SellSnap</Link>
          <h1 className={styles.title}>
            {page === 'signup' ? 'Create your account' : page === 'forgot' ? 'Reset your password' : 'Welcome back'}
          </h1>
          <p className={styles.subtitle}>
            {page === 'signup' ? 'Start selling in seconds' : page === 'forgot' ? 'We\'ll send you a reset link' : 'Log in to your dashboard'}
          </p>
        </div>

        {page === 'signup' ? (
          <form action={signupAction} className={styles.form}>
            {step === 1 && (
              <>
                <label className={styles.field}>
                  <span className={styles.label}>Full name</span>
                  <input
                    name="name"
                    type="text"
                    required
                    autoFocus
                    autoComplete="name"
                    value={nameValue}
                    className={`${styles.input} ${step1Errors.name || signupState.errors?.name ? styles.inputError : ''}`}
                    style={nameDone ? { background: 'var(--color-inverse-on-surface)' } : undefined}
                    placeholder="Your name"
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      setNameValue(val);
                      if (val.length > 0 && val.length < 2) {
                        setStep1Errors((p) => ({ ...p, name: 'Must be at least 2 characters' }));
                      } else {
                        setStep1Errors((p) => ({ ...p, name: undefined }));
                      }
                    }}
                    onAnimationStart={(e) => {
                      if (e.animationName === 'onAutoFillStart') setNameDone(true);
                    }}
                    onBlur={(e) => {
                      if (!e.currentTarget.value.trim()) {
                        setStep1Errors((p) => ({ ...p, name: 'This field cannot be empty' }));
                      } else {
                        setNameDone(true);
                      }
                    }}
                  />
                  {step1Errors.name && <span className={styles.errorText}>{step1Errors.name}</span>}
                  {!step1Errors.name && signupState.errors?.name && (
                    <span className={styles.errorText}>{signupState.errors.name[0]}</span>
                  )}
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Email</span>
                  <input
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={emailValue}
                    className={`${styles.input} ${step1Errors.email || signupState.errors?.email ? styles.inputError : ''}`}
                    style={emailDone ? { background: 'var(--color-inverse-on-surface)' } : undefined}
                    placeholder="you@example.com"
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      setEmailValue(val);
                      if (val.length > 0 && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
                        setStep1Errors((p) => ({ ...p, email: 'Enter a valid email address' }));
                      } else {
                        setStep1Errors((p) => ({ ...p, email: undefined }));
                      }
                    }}
                    onAnimationStart={(e) => {
                      if (e.animationName === 'onAutoFillStart') setEmailDone(true);
                    }}
                    onBlur={(e) => {
                      const val = e.currentTarget.value.trim();
                      if (val && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)) {
                        setEmailDone(true);
                      }
                    }}
                  />
                  {step1Errors.email && <span className={styles.errorText}>{step1Errors.email}</span>}
                  {!step1Errors.email && signupState.errors?.email && (
                    <span className={styles.errorText}>{signupState.errors.email[0]}</span>
                  )}
                </label>
                <button type="button" onClick={handleContinue} disabled={hasEmailError} className={styles.submit}>
                  Continue
                  <ArrowRight size={20} />
                </button>
              </>
            )}
            {step === 2 && (
              <>
                <input type="hidden" name="name" value={nameValue} />
                <input type="hidden" name="email" value={emailValue} />
                <button type="button" onClick={() => setStep(1)} className={styles.backBtn}>
                  &larr; Back
                </button>
                <label className={styles.field}>
                  <span className={styles.label}>Business name</span>
                  <input
                    name="businessName"
                    type="text"
                    required
                    autoFocus
                    autoComplete="organization"
                    className={`${styles.input} ${step2Errors.businessName || signupState.errors?.businessName ? styles.inputError : ''}`}
                    style={businessNameDone ? { background: 'var(--color-inverse-on-surface)' } : undefined}
                    placeholder="Your store or brand name"
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      if (val.length > 0 && val.length < 2) {
                        setStep2Errors((p) => ({ ...p, businessName: 'Must be at least 2 characters' }));
                      } else {
                        setStep2Errors((p) => ({ ...p, businessName: undefined }));
                      }
                    }}
                    onAnimationStart={(e) => {
                      if (e.animationName === 'onAutoFillStart') setBusinessNameDone(true);
                    }}
                    onBlur={(e) => {
                      if (!e.currentTarget.value.trim()) {
                        setStep2Errors((p) => ({ ...p, businessName: 'This field cannot be empty' }));
                      } else {
                        setBusinessNameDone(true);
                      }
                    }}
                  />
                  {step2Errors.businessName && <span className={styles.errorText}>{step2Errors.businessName}</span>}
                  {!step2Errors.businessName && signupState.errors?.businessName && (
                    <span className={styles.errorText}>{signupState.errors.businessName[0]}</span>
                  )}
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Password</span>
                  <div className={styles.inputWrapper}>
                    <input
                      ref={passwordInputRef}
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      className={`${styles.input} ${step2Errors.password || signupState.errors?.password ? styles.inputError : ''}`}
                      style={passwordDone ? { background: 'var(--color-inverse-on-surface)' } : undefined}
                      placeholder="At least 8 characters"
                      minLength={8}
                    onChange={(e) => {
                      const val = e.currentTarget.value;
                      setPasswordValue(val);
                      const reqs = {
                        length: val.length >= 8,
                        uppercase: /[A-Z]/.test(val),
                        lowercase: /[a-z]/.test(val),
                        number: /[0-9]/.test(val),
                      };
                      setPasswordReqsMet(reqs);
                      if (!passwordTouched) setPasswordTouched(true);
                      const allMet = reqs.length && reqs.uppercase && reqs.lowercase && reqs.number;
                      if (allMet) {
                        setStep2Errors((p) => ({ ...p, password: undefined }));
                        setPasswordDone(true);
                      }
                    }}
                    onAnimationStart={(e) => {
                      if (e.animationName === 'onAutoFillStart') setPasswordDone(true);
                    }}
                    onBlur={(e) => {
                      const val = e.currentTarget.value;
                      if (!val) {
                        setStep2Errors((p) => ({ ...p, password: 'This field cannot be empty' }));
                        return;
                      }
                      const reqs = {
                        length: val.length >= 8,
                        uppercase: /[A-Z]/.test(val),
                        lowercase: /[a-z]/.test(val),
                        number: /[0-9]/.test(val),
                      };
                      setPasswordReqsMet(reqs);
                      if (!passwordTouched) setPasswordTouched(true);
                      const allMet = reqs.length && reqs.uppercase && reqs.lowercase && reqs.number;
                      if (allMet) {
                        setStep2Errors((p) => ({ ...p, password: undefined }));
                        setPasswordDone(true);
                      }
                    }}
                  />
                  {passwordValue.length > 0 && (
                    <button
                      type="button"
                      className={styles.toggleBtn}
                      aria-pressed={showPassword}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      onClick={() => {
                        setShowPassword(prev => !prev);
                        requestAnimationFrame(() => passwordInputRef.current?.focus());
                      }}
                    >
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  )}
                </div>
                  {step2Errors.password && <span className={styles.errorText}>{step2Errors.password}</span>}
                  {!step2Errors.password && signupState.errors?.password && (
                    <span className={styles.errorText}>{signupState.errors.password[0]}</span>
                  )}
                  {passwordTouched && !passwordDone && (
                    <ul className={styles.reqList}>
                      {!passwordReqsMet.uppercase && <li className={styles.reqItem}>Password must contain one uppercase letter</li>}
                      {passwordReqsMet.uppercase && !passwordReqsMet.lowercase && <li className={styles.reqItem}>Password must contain one lowercase letter</li>}
                      {passwordReqsMet.uppercase && passwordReqsMet.lowercase && !passwordReqsMet.number && <li className={styles.reqItem}>Password must contain one number</li>}
                      {passwordReqsMet.uppercase && passwordReqsMet.lowercase && passwordReqsMet.number && !passwordReqsMet.length && <li className={styles.reqItem}>Password must contain at least 8 characters</li>}
                    </ul>
                  )}
                </label>
                <SubmitButton label="Create account" pendingLabel="Creating account..." />
              </>
            )}
          </form>
        ) : page === 'forgot' ? (
          <form action={forgotAction} className={styles.form}>
            <p className={styles.forgotDescription}>Enter the email address associated with your account, and we'll send you a link to reset your password.</p>
            <label className={styles.field}>
              <span className={styles.label}>Email</span>
              <input
                name="email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                className={`${styles.input} ${forgotState?.errors?.email ? styles.inputError : ''}`}
                placeholder="you@example.com"
              />
              {forgotState?.errors?.email && (
                <span className={styles.errorText}>{forgotState.errors.email[0]}</span>
              )}
            </label>
            {forgotState?.ok && forgotState.message && (
              <div className={styles.successBox} role="status">{forgotState.message}</div>
            )}
            <SubmitButton label="Send reset link" pendingLabel="Sending..." />
            <button type="button" onClick={() => setPage('login')} className={styles.backLink}>Back to log in</button>
          </form>
        ) : (
          <form action={loginAction} className={styles.form} onSubmit={(e) => {
              const form = e.currentTarget;
              const email = (form.elements.namedItem('email') as HTMLInputElement)?.value.trim();
              const password = (form.elements.namedItem('password') as HTMLInputElement)?.value;
              const errors: { email?: string; password?: string } = {};
              if (!email) errors.email = 'This field cannot be empty';
              if (!password) errors.password = 'This field cannot be empty';
              setLoginErrors(errors);
              if (Object.keys(errors).length > 0) e.preventDefault();
            }}>
            <label className={styles.field}>
              <span className={styles.label}>Email</span>
              <input
                name="email"
                type="email"
                required
                autoFocus
                autoComplete="email"
                className={`${styles.input} ${loginErrors.email ? styles.inputError : ''}`}
                placeholder="you@example.com"
                onChange={() => setLoginErrors((p) => ({ ...p, email: undefined }))}
                onFocus={() => setLoginServerError(null)}
              />
              {loginErrors.email && <span className={styles.errorText}>{loginErrors.email}</span>}
            </label>
            <label className={styles.field}>
              <div className={styles.labelRow}>
                <span className={styles.label}>Password</span>
                <button type="button" onClick={() => setPage('forgot')} className={styles.forgotLink}>Forgot password?</button>
              </div>
              <input
                name="password"
                type="password"
                required
                autoComplete="current-password"
                className={`${styles.input} ${loginErrors.password ? styles.inputError : ''}`}
                placeholder="Enter your password"
                onChange={() => setLoginErrors((p) => ({ ...p, password: undefined }))}
                onFocus={() => setLoginServerError(null)}
              />
              {loginErrors.password && <span className={styles.errorText}>{loginErrors.password}</span>}
            </label>
            <SubmitButton label="Log in" pendingLabel="Logging in..." />
          </form>
        )}

        <p className={styles.switchText}>
          {page === 'signup' ? (
            <>
              Already have an account?{' '}
              <button type="button" onClick={() => { setPage('login'); setStep(1); }} className={styles.switchLink}>
                Log in
              </button>
            </>
          ) : page === 'forgot' ? null : (
            <>
              Don&apos;t have an account?{' '}
              <button type="button" onClick={() => setPage('signup')} className={styles.switchLink}>
                Sign up
              </button>
            </>
          )}
        </p>
        </div>
    </div>
    </div>
  );
}
