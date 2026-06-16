'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Polls the order status while waiting for the Flutterwave webhook
 * to process the payment. Refreshes the page once the order is marked as paid.
 */
export function PaymentPolling({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);

  useEffect(() => {
    if (attempts > 30) return;

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/orders/${orderId}/status`);
        const data = await res.json();
        if (data.status === 'paid') {
          router.replace(`/payment/success?orderId=${orderId}`);
        } else {
          setAttempts((a) => a + 1);
        }
      } catch {
        setAttempts((a) => a + 1);
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [attempts, orderId, router]);

  if (attempts > 10) {
    return (
      <p style={{ fontSize: 13, color: '#767680', textAlign: 'center', marginTop: 8 }}>
        Still confirming... We&rsquo;ll send a receipt once the payment is confirmed.
      </p>
    );
  }

  return null;
}
