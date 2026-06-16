import Link from 'next/link';
import styles from './not-found.module.css';

export default function ProductNotFound() {
  return (
    <main className={styles.page}>
      <div className={styles.card}>
        <h1 className={styles.title}>Product not available</h1>
        <p className={styles.text}>
          This product link is invalid or has been removed.
        </p>
        <Link href="/" className={styles.link}>Go home</Link>
      </div>
    </main>
  );
}
