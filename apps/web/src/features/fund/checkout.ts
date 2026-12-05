/** Razorpay's Checkout script: it adds `window.Razorpay`. */
export const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

/** What Checkout hands back when the payment succeeds (checked again on the server). */
export type CheckoutSuccess = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

export type CheckoutOptions = {
  keyId: string;
  orderId: string;
  /** Rupees; Checkout shows the order's amount. */
  amount: number;
  name: string;
  phone: string;
};

/** The backer closed Checkout without paying. */
export class CheckoutDismissed extends Error {
  constructor() {
    super('Payment cancelled.');
    this.name = 'CheckoutDismissed';
  }
}

type RazorpayInstance = {
  open: () => void;
  on: (event: 'payment.failed', cb: (r: { error?: { description?: string } }) => void) => void;
};
type RazorpayCtor = new (options: Record<string, unknown>) => RazorpayInstance;

let loading: Promise<RazorpayCtor> | null = null;

/** Loads checkout.js once, on the first Pay (nothing from Razorpay loads with the page). */
export function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor };
  if (w.Razorpay) return Promise.resolve(w.Razorpay);
  loading ??= new Promise<RazorpayCtor>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = CHECKOUT_SRC;
    script.async = true;
    script.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error('no Razorpay')));
    script.onerror = () => reject(new Error('checkout.js failed to load'));
    document.head.appendChild(script);
  }).catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}

/**
 * Opens Razorpay Checkout for an order. Resolves when the backer has paid; rejects with
 * CheckoutDismissed when they close it, or an Error with Razorpay's reason when it fails.
 * Checkout itself offers UPI, cards, net banking and wallets.
 */
export async function payWithCheckout(o: CheckoutOptions): Promise<CheckoutSuccess> {
  let Razorpay: RazorpayCtor;
  try {
    Razorpay = await loadCheckout();
  } catch {
    throw new Error('Razorpay could not load. Check your connection and try again.');
  }
  return new Promise<CheckoutSuccess>((resolve, reject) => {
    let failure: string | null = null;
    const rzp = new Razorpay({
      key: o.keyId,
      order_id: o.orderId,
      amount: o.amount * 100,
      currency: 'INR',
      name: 'StepQ',
      description: 'Fund StepQ',
      prefill: { name: o.name, contact: o.phone },
      notes: { source: 'stepq.in/fund' },
      theme: { color: '#0A7F3F' },
      handler: (r: CheckoutSuccess) => resolve(r),
      modal: {
        // Checkout stays open after a failed attempt so they can retry; closing it ends here.
        ondismiss: () => reject(failure ? new Error(failure) : new CheckoutDismissed()),
      },
    });
    rzp.on('payment.failed', (r) => {
      failure = `Payment failed: ${r.error?.description ?? 'please try again.'}`;
    });
    rzp.open();
  });
}
