import { expect, test, type Page } from '@playwright/test';
import { readMail, readRows, resetDb } from './helpers/db';
import { fakeCheckout, readOrders, resetRazorpay } from './helpers/razorpay';

test.beforeEach(async ({ page }) => {
  await resetDb();
  await resetRazorpay();
  await fakeCheckout(page);
});

const form = (page: Page) => page.getByRole('form', { name: 'Your details' });
const checkout = (page: Page) => page.getByRole('dialog', { name: 'Razorpay Checkout' });

async function fillDetails(page: Page) {
  await form(page).getByLabel('Name', { exact: true }).fill('Riya Sharma');
  await form(page).getByLabel('Contact number').fill('+91 98765 43210');
}

test('the page has no UPI QR code or UPI ID: Razorpay is the only way to pay', async ({ page }) => {
  await page.goto('/fund');
  await expect(page.getByRole('heading', { name: 'Fund StepQ', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pay securely with Razorpay' })).toBeVisible();
  await expect(page.getByRole('img', { name: /QR code/ })).toHaveCount(0);
  await expect(page.getByText(/oksbi|scan to pay/i)).toHaveCount(0);
  await expect(page.locator('a[href^="upi:"]')).toHaveCount(0);
  // checkout.js loads only once someone taps Pay.
  expect(await page.evaluate(() => 'Razorpay' in window)).toBe(false);
  const res = await page.request.get('/fund');
  expect(res.headers()['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
  // Checkout posts the card OTP / net banking form from this page into its pop-up.
  expect(res.headers()['content-security-policy']).toContain(
    "form-action 'self' https://*.razorpay.com",
  );
  expect(res.headers()['content-security-policy']).not.toContain("form-action 'self';");
});

test('pick ₹251 → Razorpay Checkout → paid → thank-you; verified, on the wall, founder told', async ({
  page,
}) => {
  await page.goto('/fund');
  const f = form(page);
  // Figma sample state: ₹501 preselected, wall checkbox on.
  await expect(f.getByRole('radio', { name: '₹501' })).toHaveAttribute('aria-checked', 'true');
  await expect(f.getByLabel('Show my name on the sponsor wall')).toBeChecked();
  await expect(f.getByRole('button', { name: 'Pay ₹501' })).toBeVisible();

  await f.getByRole('radio', { name: '₹251' }).click();
  await fillDetails(page);
  await f.getByRole('button', { name: 'Pay ₹251' }).dblclick();

  await expect(checkout(page)).toContainText('StepQ · Fund StepQ · ₹251');
  const orders = await readOrders();
  expect(orders).toHaveLength(1);
  expect(orders[0]).toMatchObject({ amount: 25100, currency: 'INR' });
  const options = await page.evaluate(
    () => (window as unknown as { __rzpOptions: Record<string, unknown>[] }).__rzpOptions[0],
  );
  expect(options).toMatchObject({
    key: 'rzp_test_E2E',
    order_id: orders[0]!.id,
    prefill: { name: 'Riya Sharma', contact: '+919876543210' },
  });
  const pending = await readRows<{ status: string; razorpayOrderId: string }>('backings');
  expect(pending).toHaveLength(1);
  expect(pending[0]).toMatchObject({ status: 'pending', razorpayOrderId: orders[0]!.id });

  await checkout(page).getByRole('button', { name: 'Pay (test)' }).click();
  await expect(page).toHaveURL(/\/fund\/thank-you\?amount=251$/);
  await expect(page.getByRole('heading', { name: 'Thank you for backing StepQ' })).toBeVisible();
  await expect(page.getByRole('main')).toContainText(
    'We have recorded your payment of ₹251. It is verified, so your name is on the sponsor wall if you chose to show it.',
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);

  const [paid] = await readRows<{ status: string; razorpayPaymentId: string; wallName: string }>(
    'backings',
  );
  expect(paid).toMatchObject({ status: 'verified', wallName: 'Riya S.' });
  expect(paid!.razorpayPaymentId).toMatch(/^pay_/);
  await expect.poll(async () => (await readMail({ template: 'backingAlert' })).length).toBe(1);
});

test('closing Checkout keeps the form; a changed amount opens a new order', async ({ page }) => {
  await page.goto('/fund');
  await fillDetails(page);
  await form(page).getByRole('button', { name: 'Pay ₹501' }).click();
  await checkout(page).getByRole('button', { name: 'Close (test)' }).click();
  await expect(form(page).getByRole('status')).toHaveText(
    'Payment cancelled. Nothing was charged; tap Pay to try again.',
  );
  await expect(page).toHaveURL(/\/fund$/);
  expect((await readRows<{ status: string }>('backings'))[0]?.status).toBe('pending');

  await form(page).getByRole('radio', { name: '₹101' }).click();
  await form(page).getByRole('button', { name: 'Pay ₹101' }).click();
  await expect(checkout(page)).toContainText('₹101');
  expect((await readOrders()).map((o) => o.amount)).toEqual([50100, 10100]);
  await checkout(page).getByRole('button', { name: 'Pay (test)' }).click();
  await expect(page).toHaveURL(/\/fund\/thank-you\?amount=101$/);
});

test("a failed payment shows Razorpay's reason after Checkout closes", async ({ page }) => {
  await page.goto('/fund');
  await fillDetails(page);
  await form(page).getByRole('button', { name: 'Pay ₹501' }).click();
  await checkout(page).getByRole('button', { name: 'Fail (test)' }).click();
  await checkout(page).getByRole('button', { name: 'Close (test)' }).click();
  await expect(form(page).getByRole('alert')).toHaveText('Payment failed: Card declined (test)');
  expect((await readRows<{ status: string }>('backings'))[0]?.status).toBe('pending');
});

test('once paid, the home wall shows the name live', async ({ page, browser }) => {
  const home = await (await browser.newContext()).newPage();
  await home.goto('/');
  await expect(home.getByText('Our early backers')).toHaveCount(0);

  await page.goto('/fund');
  await fillDetails(page);
  await form(page).getByRole('button', { name: 'Pay ₹501' }).click();
  await checkout(page).getByRole('button', { name: 'Pay (test)' }).click();
  await expect(page).toHaveURL(/thank-you/);

  const wall = home.getByRole('region', { name: 'Our early backers' });
  await expect(wall.getByRole('listitem')).toHaveText(['Riya S.']);
});

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'desktop flow');

  test('Other focuses the amount; a custom amount deselects chips; 0 is refused', async ({
    page,
  }) => {
    await page.goto('/fund');
    const f = form(page);
    const amount = f.getByLabel('Or enter an amount (₹)');
    await expect(amount).toHaveValue('501');

    await f.getByRole('radio', { name: 'Other' }).click();
    await expect(amount).toBeFocused();
    await expect(f.getByRole('button', { name: 'Pay' })).toBeVisible();

    await amount.fill('1001');
    await expect(f.getByRole('button', { name: 'Pay ₹1,001' })).toBeVisible();
    for (const chip of ['₹101', '₹251', '₹501', '₹1,001'])
      await expect(f.getByRole('radio', { name: chip })).toHaveAttribute('aria-checked', 'false');

    await fillDetails(page);
    await amount.fill('0');
    await f.getByRole('button', { name: 'Pay' }).click();
    await expect(f.locator('#fund-amount-error')).toHaveText('Enter an amount');
    await expect(checkout(page)).toHaveCount(0);
    expect(await readRows('backings')).toHaveLength(0);
  });

  test('W08 without a valid amount leaves the amount out', async ({ page }) => {
    for (const q of ['', '?amount=abc', '?amount=0', '?amount=100001', '?amount=1.5']) {
      await page.goto(`/fund/thank-you${q}`);
      await expect(page.getByRole('main')).toContainText(
        'We have recorded your payment. It is verified, so your name is on the sponsor wall',
      );
    }
    await expect(page.getByRole('link', { name: 'Back to home' })).toHaveAttribute('href', '/');
  });
});

test.describe('phone layout', () => {
  test.skip(({ isMobile }) => !isMobile, 'phone layout');

  test('the form comes right after the intro', async ({ page }) => {
    await page.goto('/fund');
    const intro = await page.getByRole('heading', { name: 'Fund StepQ', level: 1 }).boundingBox();
    const formBox = await form(page).boundingBox();
    expect(formBox!.y).toBeGreaterThan(intro!.y);
  });
});
