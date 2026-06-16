'use client';

import { useState, useRef, FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createProduct } from '@/lib/actions/product';
import styles from './page.module.css';

export default function NewProductPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;

    setFile(f);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result as string);
    reader.readAsDataURL(f);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!file) {
      setError('Please select an image');
      return;
    }

    setUploading(true);

    try {
      const uploadForm = new FormData();
      uploadForm.set('file', file);

      const uploadRes = await fetch('/api/upload', {
        method: 'POST',
        body: uploadForm,
      });

      if (!uploadRes.ok) {
        const err = await uploadRes.json();
        throw new Error(err.error ?? 'Upload failed');
      }

      const { url } = await uploadRes.json();

      const formData = new FormData(formRef.current!);
      formData.set('imageUrl', url);

      await createProduct(formData);
      router.push('/dashboard/products');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setUploading(false);
    }
  }

  return (
    <div>
      <h1 className={styles.heading}>New product</h1>

      {error && <div className={styles.error}>{error}</div>}

      <form ref={formRef} onSubmit={handleSubmit} className={styles.form}>
        <label className={styles.field}>
          <span className={styles.label}>Product name</span>
          <input
            name="name"
            type="text"
            required
            className={styles.input}
            placeholder="e.g. Premium Sneakers"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Description</span>
          <textarea
            name="description"
            required
            className={styles.textarea}
            placeholder="Describe what you're selling..."
            rows={4}
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Price (₦)</span>
          <input
            name="price"
            type="number"
            required
            step="0.01"
            min="1"
            className={styles.input}
            placeholder="e.g. 15000"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>Image</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileSelect}
            required
            className={styles.fileInput}
          />
          {preview && (
            <div className={styles.previewWrap}>
              <img src={preview} alt="Preview" className={styles.preview} />
            </div>
          )}
          <span className={styles.hint}>JPEG, PNG, WebP or GIF. Max 10MB.</span>
        </label>

        <button type="submit" disabled={uploading} className={styles.submit}>
          {uploading ? 'Uploading image...' : 'Create product'}
        </button>
      </form>
    </div>
  );
}
