import Link from 'next/link';
import styles from './page.module.css';

export default function HomePage() {
  return (
    <main className={styles.hero}>
      <div className={styles.logo}>SellSnap</div>
      <div className={`container ${styles.heroContent}`}>
        <div className={styles.badge}>Built for WhatsApp Sellers</div>

        <h1 className={styles.headline}>
          Stop Sending<br />
          <span className={styles.accent}>Account Numbers</span>
        </h1>

        <p className={styles.subheadline}>
          Create a link. Share it. Get paid.
        </p>

        <div className={styles.actions}>
          <Link href="/auth" className={styles.btnPrimary} id="hero-cta-signup">
            Get my link free
          </Link>
        </div>

        <p className={styles.hint}>No credit card required</p>
      </div>

      {/* Decorative background orbs */}
      <div className={styles.orb1} aria-hidden="true" />
      <div className={styles.orb2} aria-hidden="true" />
    </main>
  );
}
