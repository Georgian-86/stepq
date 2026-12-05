import type { Page } from '@playwright/test';
import { BASE_URL } from './db';

/** The Razorpay stand-in (razorpayMock.mjs), on the port after the site's. */
export const RAZORPAY_MOCK_URL = `http://127.0.0.1:${Number(new URL(BASE_URL).port) + 1}`;
export const RAZORPAY_E2E_ENV = {
  RAZORPAY_KEY_ID: 'rzp_test_E2E',
  RAZORPAY_KEY_SECRET: 'e2e-razorpay-secret',
  RAZORPAY_WEBHOOK_SECRET: 'e2e-razorpay-webhook',
  RAZORPAY_API_URL: `${RAZORPAY_MOCK_URL}/v1`,
};

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

/**
 * Serves a fake checkout.js in place of Razorpay's: `new Razorpay(options).open()` shows a
 * dialog "Razorpay Checkout" with the amount and the options, and buttons that pay the order
 * through the stand-in (calling options.handler with a correctly signed result), fail it
 * (payment.failed) or close it (modal.ondismiss).
 */
export async function fakeCheckout(page: Page): Promise<void> {
  await page.route(CHECKOUT_SRC, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `(() => {
  const MOCK = ${JSON.stringify(RAZORPAY_MOCK_URL)};
  window.__rzpOptions = [];
  window.Razorpay = class {
    constructor(o) { this.o = o; this.failed = []; window.__rzpOptions.push(o); }
    on(event, cb) { if (event === 'payment.failed') this.failed.push(cb); }
    open() {
      const o = this.o;
      const d = document.createElement('div');
      d.setAttribute('role', 'dialog');
      d.setAttribute('aria-label', 'Razorpay Checkout');
      d.style.cssText = 'position:fixed;inset:20%;background:#fff;z-index:9999;padding:16px';
      const p = document.createElement('p');
      p.textContent = o.name + ' · ' + o.description + ' · ₹' + (o.amount / 100) + ' · ' + o.order_id;
      d.appendChild(p);
      const button = (label, fn) => {
        const b = document.createElement('button');
        b.textContent = label;
        b.onclick = fn;
        d.appendChild(b);
      };
      button('Pay (test)', async () => {
        const r = await fetch(MOCK + '/test/pay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ order_id: o.order_id }),
        });
        d.remove();
        o.handler(await r.json());
      });
      button('Fail (test)', () =>
        this.failed.forEach((cb) => cb({ error: { description: 'Card declined (test)' } })),
      );
      button('Close (test)', () => { d.remove(); o.modal && o.modal.ondismiss && o.modal.ondismiss(); });
      document.body.appendChild(d);
    }
  };
})();`,
    }),
  );
}

/** Orders the site opened at the stand-in, oldest first. */
export async function readOrders(): Promise<
  { id: string; amount: number; currency: string; receipt: string; status: string }[]
> {
  return (await fetch(`${RAZORPAY_MOCK_URL}/test/orders`)).json();
}

export async function resetRazorpay(): Promise<void> {
  await fetch(`${RAZORPAY_MOCK_URL}/test/reset`, { method: 'POST' });
}
