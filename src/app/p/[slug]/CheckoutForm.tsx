'use client';

import { useState, useRef, useEffect, FormEvent } from 'react';
import { useFormStatus } from 'react-dom';
import { Lock, AlertCircle } from 'lucide-react';
import { checkout } from '@/lib/actions/checkout';
import styles from './page.module.css';

interface CheckoutFormProps {
  slug: string;
  description: string;
}

const STORAGE_KEY = 'sellsnap_email';

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function SubmitButton() {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      className={`${styles.cta} ${pending ? styles.ctaLoading : ''}`}
      disabled={pending}
    >
      {pending ? (
        <>
          <span className={styles.spinner} />
          Opening secure payment&hellip;
        </>
      ) : (
        'Proceed to pay'
      )}
    </button>
  );
}

export function CheckoutForm({ slug, description }: CheckoutFormProps) {
  const [name, setName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameTouched, setNameTouched] = useState(false);
  const [email, setEmail] = useState('');
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const descriptionRef = useRef<HTMLParagraphElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [needsToggle, setNeedsToggle] = useState(false);

  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) setEmail(saved);
  }, []);

  useEffect(() => {
    if (email) localStorage.setItem(STORAGE_KEY, email);
  }, [email]);

  useEffect(() => {
    if (descriptionRef.current) {
      const lineHeight = parseFloat(getComputedStyle(descriptionRef.current).lineHeight);
      const maxHeight = lineHeight * 4;
      setNeedsToggle(descriptionRef.current.scrollHeight > maxHeight);
    }
  }, []);

  function validateName(value: string): string | null {
    if (!value.trim()) return 'Field cannot be empty';
    if (value.trim().length < 2) return 'Must be at least 2 characters';
    return null;
  }

  function validateEmail(value: string): string | null {
    if (!value.trim()) return 'Enter your email address to continue.';
    if (!isValidEmail(value.trim())) return 'Check that your email address is correct.';
    return null;
  }

  function handleNameBlur() {
    setNameTouched(true);
    setNameError(validateName(name));
  }

  function handleNameChange(value: string) {
    setName(value);
    setSubmitError(null);
    if (nameTouched) setNameError(validateName(value));
  }

  function handleEmailBlur() {
    setEmailTouched(true);
    setEmailError(validateEmail(email));
  }

  function handleEmailChange(value: string) {
    setEmail(value);
    setSubmitError(null);
    if (emailTouched) setEmailError(validateEmail(value));
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    setNameTouched(true);
    setEmailTouched(true);

    const nErr = validateName(name);
    const eErr = validateEmail(email);
    setNameError(nErr);
    setEmailError(eErr);

    if (nErr || eErr) {
      e.preventDefault();
    }
  }

  function inputClass(
    touched: boolean,
    error: string | null,
    value: string
  ): string {
    const cls = [styles.input];
    if (touched && error) cls.push(styles.inputError);
    if (touched && !error && value) cls.push(styles.inputValid);
    return cls.join(' ');
  }

  return (
    <div>
      <div className={styles.descriptionWrap}>
        <p
          ref={descriptionRef}
          className={`${styles.description} ${expanded ? styles.descriptionExpanded : styles.descriptionCollapsed}`}
        >
          {description}
        </p>
        {needsToggle && (
          <button
            type="button"
            onClick={() => setExpanded(!expanded)}
            className={styles.readMoreBtn}
          >
            {expanded ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>

      <form
        ref={formRef}
        action={checkout.bind(null, slug)}
        onSubmit={handleSubmit}
        noValidate
      >
        <input type="hidden" name="name" value={name || 'Buyer'} />

        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor="checkout-name">
            Your name
          </label>
          <span className={styles.fieldSupport}>
            So the seller knows who&rsquo;s buying.
          </span>
          <div className={styles.inputWrap}>
            <input
              ref={nameRef}
              id="checkout-name"
              type="text"
              name="displayName"
              autoComplete="name"
              placeholder="e.g. Chisom Okafor"
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              onBlur={handleNameBlur}
              className={inputClass(nameTouched, nameError, name)}
              required
            />
          </div>
          {nameTouched && nameError && (
            <span className={styles.errorText}>
              <AlertCircle size={14} />
              {nameError}
            </span>
          )}
        </div>

        <div className={styles.fieldGroup}>
          <label className={styles.fieldLabel} htmlFor="checkout-email">
            Email address
          </label>
          <span className={styles.fieldSupport}>
            Your receipt and purchase confirmation will be sent here.
          </span>
          <div className={styles.inputWrap}>
            <input
              id="checkout-email"
              type="email"
              name="email"
              inputMode="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              onBlur={handleEmailBlur}
              className={inputClass(emailTouched, emailError, email)}
              required
            />
          </div>
          {emailTouched && emailError && (
            <span className={styles.errorText}>
              <AlertCircle size={14} />
              {emailError}
            </span>
          )}
        </div>

        <div className={styles.ctaWrap}>
          <SubmitButton />
        </div>

        <div className={styles.trustRow}>
          <Lock size={13} />
          You&rsquo;ll complete your payment securely on the next screen.
        </div>
      </form>

      {submitError && (
        <div className={styles.errorRecovery}>
          <AlertCircle size={18} className={styles.errorRecoveryIcon} />
          <div>{submitError}</div>
        </div>
      )}
    </div>
  );
}
