import { toMajorUnits } from '@/lib/money';

const FLW_BASE_URL = 'https://api.flutterwave.com/v3';

/**
 * Resolves the actual Flutterwave secret key.
 * If FLW_SECRET_KEY contains a public key (FLWPUBK_) instead of a secret key,
 * falls back to FLW_PUBLIC_KEY if it looks like a secret key (FLWSECK_).
 * This handles the common case where users swap the two values in .env.
 */
function resolveSecretKey(): string {
  const secret = process.env.FLW_SECRET_KEY || '';
  const pub = process.env.FLW_PUBLIC_KEY || '';
  if (secret.startsWith('FLWSECK_')) return secret;
  if (pub.startsWith('FLWSECK_')) return pub;
  return secret;
}

function isTestKey(key: string): boolean {
  return key.startsWith('FLWSECK_TEST-') || key.startsWith('FLWPUBK_TEST-') || key === 'dummy_flw_secret_key';
}

interface InitializePaymentParams {
  txRef: string;
  amount: number;
  customerEmail: string;
  customerName: string;
  productName: string;
  redirectUrl: string;
}

interface InitializePaymentResult {
  ok: true;
  paymentLink: string;
}

/**
 * Initialize a Flutterwave payment and return the hosted checkout link.
 * Attempts the real Flutterwave API. Falls back to mock mode for test keys.
 */
export async function initializePayment(
  params: InitializePaymentParams
): Promise<InitializePaymentResult | { ok: false; error: string }> {
  const { txRef, amount, customerEmail, customerName, productName, redirectUrl } = params;
  const secretKey = resolveSecretKey();

  const body = {
    tx_ref: txRef,
    amount: toMajorUnits(amount),
    currency: 'NGN',
    redirect_url: redirectUrl,
    customer: { email: customerEmail, name: customerName },
    customizations: {
      title: productName,
      description: `Payment for ${productName}`,
    },
    payment_options: 'card,banktransfer,ussd',
  };

  // Attempt real Flutterwave API call
  try {
    const response = await fetch(`${FLW_BASE_URL}/payments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });

    const data = (await response.json()) as {
      status: string;
      message: string;
      data?: { link: string };
    };

    if (data.status === 'success' && data.data?.link) {
      return { ok: true, paymentLink: data.data.link };
    }
  } catch (err) {
    console.warn('[flutterwave] API request failed:', err);
  }

  // Fall back to mock mode for test keys
  if (isTestKey(secretKey)) {
    const mockTxId = `mock_tx_${txRef}_${toMajorUnits(amount)}_${Date.now()}`;
    return {
      ok: true,
      paymentLink: `${redirectUrl}&transaction_id=${mockTxId}&status=successful`,
    };
  }

  return { ok: false, error: 'Payment initialization failed. Check your Flutterwave configuration.' };
}

interface VerifyPaymentResult {
  ok: true;
  status: string;
  txRef: string;
  amountPaid: number;
  currency: string;
  flwRef: string;
}

/**
 * Verify a transaction server-side using Flutterwave's verify endpoint.
 * Mock transactions are treated as successful when using test keys.
 */
export async function verifyPayment(
  transactionId: string
): Promise<VerifyPaymentResult | { ok: false; error: string }> {
  const secretKey = resolveSecretKey();

  // Mock transaction handling for test mode
  if (transactionId.startsWith('mock_tx_') && isTestKey(secretKey)) {
    const parts = transactionId.split('_');
    const txRef = parts.length >= 3 ? parts[2] : transactionId;
    const amountPaid = parts.length >= 4 ? parseFloat(parts[3]) : 0;
    return {
      ok: true,
      status: 'successful',
      txRef,
      amountPaid,
      currency: 'NGN',
      flwRef: `mock_flw_${transactionId}`,
    };
  }

  // Real Flutterwave verification
  try {
    const response = await fetch(`${FLW_BASE_URL}/transactions/${transactionId}/verify`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });

    const data = (await response.json()) as {
      status: string;
      message: string;
      data?: {
        status: string;
        tx_ref: string;
        amount: number;
        currency: string;
        flw_ref: string;
      };
    };

    if (data.status !== 'success' || !data.data) {
      return { ok: false, error: data.message ?? 'Verification failed' };
    }

    return {
      ok: true,
      status: data.data.status,
      txRef: data.data.tx_ref,
      amountPaid: data.data.amount,
      currency: data.data.currency,
      flwRef: data.data.flw_ref,
    };
  } catch (err) {
    console.error('[flutterwave] verifyPayment error:', err);
    return { ok: false, error: 'Failed to verify payment with gateway' };
  }
}
