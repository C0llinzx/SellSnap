'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Check, X, Camera, Pencil, ArrowRight } from 'lucide-react';
import { createProductWithSlug, checkSlug, skipStep } from '@/lib/actions/onboarding';
import styles from './onboarding.module.css';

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
    if (h > 0) {
      s += ONES[h] + ' Hundred';
      if (r > 0) s += ' and ';
    }
    if (r > 0) {
      if (r < 20) {
        s += ONES[r];
      } else {
        const t = Math.floor(r / 10);
        const o = r % 10;
        s += TENS[t];
        if (o > 0) s += '-' + ONES[o];
      }
    }
    return s;
  }

  const millions = Math.floor(num / 1000000);
  const thousands = Math.floor((num % 1000000) / 1000);
  const remainder = num % 1000;
  let result = '';

  if (millions > 0) {
    result += convertBelow1000(millions) + ' Million';
  }
  if (thousands > 0) {
    if (result) result += ' ';
    result += convertBelow1000(thousands) + ' Thousand';
  }
  if (remainder > 0) {
    if (result) result += ' ';
    result += convertBelow1000(remainder);
  }
  return result;
}

function toSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || '';
}

export default function OnboardingForm({ initialData }: { initialData: any }) {
  const router = useRouter();
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [link, setLink] = useState('');
  const [showConfetti, setShowConfetti] = useState(false);

  // Product fields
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

  // Slug
  const autoSlug = toSlug(productName);
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [slugEditing, setSlugEditing] = useState(false);
  const [slugAvail, setSlugAvail] = useState<boolean | null>(null);
  const [slugChecking, setSlugChecking] = useState(false);
  const slugTimer = useRef<ReturnType<typeof setTimeout>>();
  const slugInputRef = useRef<HTMLInputElement>(null);

  // Derived slug to display
  const displaySlug = slugEdited ? slug : (autoSlug || '');

  // Start editing slug
  function startSlugEdit() {
    setSlugEditing(true);
    setSlug(slugEdited ? slug : autoSlug);
    setTimeout(() => slugInputRef.current?.focus(), 50);
  }

  // Finish slug edit
  function finishSlugEdit() {
    setSlugEditing(false);
    const cleaned = toSlug(slug);
    if (cleaned && cleaned !== autoSlug) {
      setSlug(cleaned);
      setSlugEdited(true);
    } else if (cleaned === autoSlug || !cleaned) {
      setSlug('');
      setSlugEdited(false);
    }
  }

  // Slug availability check with debounce
  useEffect(() => {
    if (displaySlug.length >= 3 && !slugEditing) {
      setSlugChecking(true);
      slugTimer.current = setTimeout(async () => {
        const result = await checkSlug(displaySlug);
        setSlugAvail(result.available);
        setSlugChecking(false);
      }, 300);
    } else {
      setSlugAvail(null);
      setSlugChecking(false);
    }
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
    setPhotoFile(null);
    setPhotoPreview('');
    setPhotoFileName('');
    setPhotoFileSize('');
    if (fileRef.current) fileRef.current.value = '';
  }

  function handlePriceChange(value: string) {
    const digits = value.replace(/[^\d]/g, '').replace(/^0+/, '');
    if (digits === '') {
      setPriceDisplay('');
      setPriceRaw(0);
      return;
    }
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
      router.push('/dashboard');
    }
  }

  async function handleSkip() {
    await skipStep(1);
    router.refresh();
  }

  if (completed) {
    return (
      <div className={styles.page}>
        <div className={styles.orb1} aria-hidden="true" />
        <div className={styles.orb2} aria-hidden="true" />
        {showConfetti && (
          <div className={styles.confettiContainer}>
            {Array.from({ length: 30 }).map((_, i) => (
              <div
                key={i}
                className={styles.confettiPiece}
                style={{
                  left: `${Math.random() * 100}%`,
                  background: ['#5b5ef4', '#16a34a', '#f59e0b', '#ef4444', '#8b5cf6'][i % 5],
                  animationDelay: `${Math.random() * 0.5}s`,
                  width: `${4 + Math.random() * 6}px`,
                  height: `${4 + Math.random() * 6}px`,
                }}
              />
            ))}
          </div>
        )}
        <div className={styles.main}>
          <div className={styles.successScreen}>
            <div style={{ fontSize: 48 }}>🎉</div>
            <h2 className={styles.successTitle}>You&apos;re live!</h2>
            <p className={styles.successSub}>Your checkout link is ready to share.</p>
            <div className={styles.successLink}>{link}</div>
            <div className={styles.actionRow}>
              <button
                type="button"
                className={`${styles.actionBtn} ${styles.actionBtnPrimary}`}
                onClick={() => navigator.clipboard.writeText(link)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                Copy link
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`Check out my store! ${link}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${styles.actionBtn} ${styles.actionBtnOutline}`}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                Share to WhatsApp
              </a>
              <a href={link} target="_blank" rel="noopener noreferrer" className={`${styles.actionBtn} ${styles.actionBtnOutline}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                View page
              </a>
              <a href="/dashboard" className={`${styles.actionBtn} ${styles.actionBtnOutline}`}>
                Go to dashboard
              </a>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.orb1} aria-hidden="true" />
      <div className={styles.orb2} aria-hidden="true" />

      <div className={styles.main}>
        <h1 className={styles.question}>Create your first product</h1>
        <p className={styles.microcopy}>Name it, set a price, and get your link in seconds.</p>

        {/* Photo upload — empty / filled states */}
        {photoPreview ? (
          <div className={styles.photoCard}>
            <div className={styles.photoCardBody} onClick={() => fileRef.current?.click()} role="button" tabIndex={0} onKeyDown={e => { if (e.key === 'Enter') fileRef.current?.click(); }}>
              <div
                className={styles.photoThumb}
                style={{
                  backgroundImage: `url(${photoPreview})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
              <div className={styles.photoInfo}>
                <span className={styles.photoFileName}>{photoFileName}</span>
                <span className={styles.photoFileSize}>{photoFileSize}</span>
              </div>
            </div>
            <button type="button" className={styles.photoRemoveBtn} onClick={handleRemovePhoto} aria-label="Remove photo">
              <X size={14} />
            </button>
          </div>
        ) : (
          <div
            className={styles.photoUpload}
            onClick={() => fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={e => { if (e.key === 'Enter') fileRef.current?.click(); }}
          >
            <div className={styles.photoPlaceholder}>
              <Camera size={20} />
              <span className={styles.photoText}>Add product photo</span>
              <span className={styles.photoHint}>PNG or JPG, max 5MB</span>
            </div>
          </div>
        )}
        <input ref={fileRef} type="file" accept="image/*" onChange={handlePhoto} style={{ display: 'none' }} />

        <label className={styles.field}>
          <span className={styles.label}>Product name</span>
          <input
            className={`${styles.input} ${fieldErrors.name ? styles.inputError : ''}`}
            value={productName}
            onChange={e => {
              setProductName(e.target.value);
              setFieldErrors(prev => ({ ...prev, name: undefined }));
            }}
            onBlur={e => {
              if (!e.target.value.trim()) {
                setFieldErrors(prev => ({ ...prev, name: 'This field cannot be empty' }));
              }
            }}
            placeholder="e.g. Custom beaded necklace"
            autoFocus
          />
          {fieldErrors.name && <span className={styles.errorText}>{fieldErrors.name}</span>}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Price</span>
          <div className={styles.inputWrapper}>
            <span className={styles.nairaPrefix}>&#8358;</span>
            <input
              className={`${styles.input} ${fieldErrors.price ? styles.inputError : ''}`}
              type="text"
              inputMode="numeric"
              value={priceDisplay}
              onChange={e => {
                handlePriceChange(e.target.value);
                setFieldErrors(prev => ({ ...prev, price: undefined }));
              }}
              onBlur={() => {
                if (!priceDisplay) {
                  setFieldErrors(prev => ({ ...prev, price: 'This field cannot be empty' }));
                }
              }}
              placeholder="2,500"
            />
          </div>
          {fieldErrors.price && <span className={styles.errorText}>{fieldErrors.price}</span>}
          {!fieldErrors.price && priceRaw > 0 && (
            <div className={styles.priceWords}>{numberToWords(priceRaw)} naira</div>
          )}
        </label>

        <div className={styles.field}>
          <span className={styles.label}>Description</span>
          <textarea
            ref={descRef}
            className={`${styles.textarea} ${fieldErrors.description ? styles.inputError : ''}`}
            value={productDesc}
            onChange={e => {
              if (e.target.value.length <= 280) {
                setProductDesc(e.target.value);
                setFieldErrors(prev => ({ ...prev, description: undefined }));
              }
            }}
            onInput={() => {
              const el = descRef.current;
              if (!el) return;
              el.style.height = 'auto';
              el.style.height = el.scrollHeight + 'px';
            }}
            onBlur={e => {
              if (!e.target.value.trim()) {
                setFieldErrors(prev => ({ ...prev, description: 'This field cannot be empty' }));
              }
            }}
            placeholder="Brief description of your product"
            maxLength={280}
          />
          {fieldErrors.description && <span className={styles.errorText}>{fieldErrors.description}</span>}
          {!fieldErrors.description && <div className={styles.charCounter}>{productDesc.length}/280</div>}
        </div>

        {/* Live link preview */}
        <div className={styles.linkPreview}>
          <div className={styles.linkPreviewRow}>
            <span className={styles.linkPreviewBase}>sellsnap.link/</span>
            {slugEditing ? (
              <input
                ref={slugInputRef}
                className={styles.linkPreviewInput}
                value={slug}
                onChange={e => setSlug(toSlug(e.target.value))}
                onBlur={finishSlugEdit}
                onKeyDown={e => { if (e.key === 'Enter') finishSlugEdit(); }}
              />
            ) : (
              <span className={styles.linkPreviewSlug} onClick={startSlugEdit}>
                {displaySlug || 'your-product-name'}
              </span>
            )}
            <button type="button" onClick={slugEditing ? finishSlugEdit : startSlugEdit} className={styles.linkPreviewEdit} aria-label="Edit slug">
              <Pencil size={14} />
            </button>
          </div>
          {displaySlug.length >= 3 && !slugEditing && (
            <div className={styles.linkPreviewStatus}>
              {slugChecking && <span className={styles.loadingText}>Checking...</span>}
              {!slugChecking && slugAvail && (
                <span className={styles.availAvailable}><Check size={14} /> Available</span>
              )}
              {!slugChecking && slugAvail === false && (
                <span className={styles.availUnavailable}><X size={14} /> Taken</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className={styles.bottomBar}>
        <button type="button" onClick={handleSubmit} disabled={submitting || !productName.trim()} className={styles.cta}>
          {submitting ? 'Creating...' : 'Create & continue'}
          <ArrowRight size={18} />
        </button>
        <button type="button" onClick={handleSkip} className={styles.skipLink}>
          Skip for now, I&apos;ll do this later
        </button>
      </div>
    </div>
  );
}
