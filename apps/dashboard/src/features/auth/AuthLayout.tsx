import type { ReactNode } from 'react';
import styles from './AuthLayout.module.css';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  return (
    <div className={styles.page}>
      <aside className={styles.panel}>
        <p className={styles.brand}>EngageFlow</p>
        <div>
          <h2>Reach visitors while they are still deciding.</h2>
          <p className={styles.lead}>
            EngageFlow watches what people do on your site and starts a chat at the right moment.
          </p>
          <ol className={styles.flow}>
            <li>A visitor opens your pricing page</li>
            <li>Your rule notices they have been idle for 20 seconds</li>
            <li>An agent&apos;s message appears and the conversation starts</li>
          </ol>
        </div>
        <p className={styles.small}>Built for sales and support teams.</p>
      </aside>

      <main className={styles.main}>
        <div className={styles.card}>
          <p className={styles.mobileBrand}>EngageFlow</p>
          <h1>{title}</h1>
          <p className={styles.subtitle}>{subtitle}</p>
          {children}
          <p className={styles.footer}>{footer}</p>
        </div>
      </main>
    </div>
  );
}
