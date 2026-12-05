import { createHmac, timingSafeEqual } from 'node:crypto';
import { env } from './env';
import { ApiError } from './errors';

/** What Razorpay returns for an order (only the fields used here). */
export type RzpOrder = { id: string; amount: number; currency: string; receipt?: string };

/** What Razorpay returns for a payment (only the fields used here). */
export type RzpPayment = {
  id: string;
  amount: number;
  currency: string;
  status: 'created' | 'authorized' | 'captured' | 'refunded' | 'failed';
  order_id?: string | null;
};

/** The site's Razorpay keys, or a message people can read when payments are not set up. */
export function razorpayKeys() {
  const k = env.razorpay();
  if (!k.keyId || !k.keySecret) {
    throw new ApiError(
      'failed-precondition',
      'Payments are not available right now. Please try again later.',
    );
  }
  return k;
}

/** Calls the Razorpay API with the secret key. Throws with Razorpay's description on errors. */
export async function razorpay<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: unknown,
): Promise<T> {
  const { keyId, keySecret, apiUrl } = razorpayKeys();
  const res = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: { description?: string } };
  if (!res.ok) {
    throw new Error(
      `Razorpay ${method} ${path.split('?')[0]}: ${data.error?.description ?? `HTTP ${res.status}`}`,
    );
  }
  return data as T;
}

/** Compares two hex signatures in constant time. */
function sameHex(expected: string, given: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(given.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

const hmacHex = (secret: string, message: string) =>
  createHmac('sha256', secret).update(message).digest('hex');

/** Checkout's signature: HMAC-SHA256 with the key secret over "order_id|payment_id". */
export function checkoutSignatureOk(orderId: string, paymentId: string, signature: string) {
  return sameHex(hmacHex(razorpayKeys().keySecret, `${orderId}|${paymentId}`), signature);
}

/** A webhook's X-Razorpay-Signature: HMAC-SHA256 of the raw body with the webhook secret. */
export function webhookSignatureOk(rawBody: string, signature: string | null): boolean {
  const secret = env.razorpay().webhookSecret;
  if (!secret || !signature) return false;
  return sameHex(hmacHex(secret, rawBody), signature);
}

/** Makes sure an authorized payment is also captured, so the money is actually taken. */
export async function ensureCaptured(p: RzpPayment): Promise<RzpPayment> {
  if (p.status !== 'authorized') return p;
  return razorpay<RzpPayment>('POST', `/payments/${p.id}/capture`, {
    amount: p.amount,
    currency: p.currency,
  });
}
