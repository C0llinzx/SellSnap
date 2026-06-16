import styles from './Card.module.css';

interface CardProps {
  children: React.ReactNode;
  clickable?: boolean;
  className?: string;
}

export function Card({ children, clickable = false, className = '' }: CardProps) {
  const cls = [
    styles.card,
    clickable ? styles.cardClickable : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return <div className={cls}>{children}</div>;
}
