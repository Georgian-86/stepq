import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
const call = vi.fn();
vi.mock('@/lib/api', async (orig) => ({ ...(await orig<object>()), call }));
const payWithCheckout = vi.fn();
vi.mock('./checkout', async (orig) => ({ ...(await orig<object>()), payWithCheckout }));

const { FundForm } = await import('./FundForm');
const { CheckoutDismissed } = await import('./checkout');

const ORDER = { reference: 'ABCD12', amount: 251, orderId: 'order_ABC', keyId: 'rzp_test_KEY' };
const PAID = {
  razorpay_order_id: 'order_ABC',
  razorpay_payment_id: 'pay_XYZ',
  razorpay_signature: 'a'.repeat(64),
};

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText('Name'), 'Riya Sharma');
  await user.type(screen.getByLabelText('Contact number'), '98765 43210');
}

beforeEach(() => {
  call.mockReset();
  push.mockReset();
  payWithCheckout.mockReset();
});

describe('FundForm (W06)', () => {
  it('starts on ₹501; Other focuses the field; a typed amount deselects the chips', async () => {
    const user = userEvent.setup();
    render(<FundForm />);
    const amount = screen.getByLabelText('Or enter an amount (₹)');
    expect(screen.getByRole('radio', { name: '₹501' })).toHaveAttribute('aria-checked', 'true');
    expect(amount).toHaveValue('501');
    expect(screen.getByLabelText('Show my name on the sponsor wall')).toBeChecked();
    expect(screen.getByRole('button', { name: 'Pay ₹501' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: '₹1,001' }));
    expect(amount).toHaveValue('1001');
    expect(screen.getByRole('button', { name: 'Pay ₹1,001' })).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Other' }));
    expect(amount).toHaveFocus();
    expect(amount).toHaveValue('');
    expect(screen.getByRole('button', { name: 'Pay' })).toBeInTheDocument();

    await user.type(amount, '251');
    expect(screen.getByRole('button', { name: 'Pay ₹251' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '₹251' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Other' })).toHaveAttribute('aria-checked', 'true');
  });

  it('refuses 0 without calling the server', async () => {
    const user = userEvent.setup();
    render(<FundForm />);
    await fill(user);
    const amount = screen.getByLabelText('Or enter an amount (₹)');
    await user.clear(amount);
    await user.type(amount, '0');
    await user.click(screen.getByRole('button', { name: 'Pay' }));
    expect(
      await screen.findByText('Enter an amount', { selector: '#fund-amount-error' }),
    ).toBeVisible();
    expect(amount).toHaveAttribute('aria-invalid', 'true');
    expect(call).not.toHaveBeenCalled();

    // Picking a preset clears the stale error.
    await user.click(screen.getByRole('radio', { name: '₹101' }));
    expect(amount).toHaveAttribute('aria-invalid', 'false');
  });

  it('records the backing, pays the order in Razorpay Checkout, confirms it, then W08', async () => {
    const user = userEvent.setup();
    call.mockImplementation(async (name: string) =>
      name === 'recordBacking' ? ORDER : { amount: 251 },
    );
    payWithCheckout.mockResolvedValue(PAID);
    render(<FundForm />);
    await fill(user);
    await user.click(screen.getByRole('radio', { name: '₹251' }));
    await user.click(screen.getByRole('button', { name: 'Pay ₹251' }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/fund/thank-you?amount=251'));
    expect(call.mock.calls[0]![0]).toBe('recordBacking');
    expect(call.mock.calls[0]![1]).toMatchObject({
      name: 'Riya Sharma',
      phone: '+919876543210',
      amount: 251,
      showOnWall: true,
      website: '',
    });
    expect(payWithCheckout).toHaveBeenCalledWith({
      keyId: 'rzp_test_KEY',
      orderId: 'order_ABC',
      amount: 251,
      name: 'Riya Sharma',
      phone: '+919876543210',
    });
    expect(call).toHaveBeenLastCalledWith('confirmBacking', {
      orderId: 'order_ABC',
      paymentId: 'pay_XYZ',
      signature: 'a'.repeat(64),
    });
    // No QR code or UPI ID anywhere: Razorpay is the only way to pay.
    expect(screen.queryByRole('img', { name: /QR code/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/@oksbi/)).not.toBeInTheDocument();
  });

  it('closing Checkout keeps the form, says nothing was charged, and Pay opens a new order', async () => {
    const user = userEvent.setup();
    call.mockResolvedValue(ORDER);
    payWithCheckout.mockRejectedValueOnce(new CheckoutDismissed());
    render(<FundForm />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Pay ₹501' }));
    expect(await screen.findByRole('status')).toHaveTextContent(
      'Payment cancelled. Nothing was charged',
    );
    expect(push).not.toHaveBeenCalled();
    expect(call).toHaveBeenCalledTimes(1);

    payWithCheckout.mockResolvedValueOnce(PAID);
    await user.click(screen.getByRole('button', { name: 'Pay ₹501' }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    // A fresh request id, so a changed amount can never reuse the first order.
    expect(call.mock.calls[1]![1].requestId).not.toBe(call.mock.calls[0]![1].requestId);
  });

  it("shows Razorpay's reason when the payment fails, and does not confirm", async () => {
    const user = userEvent.setup();
    call.mockResolvedValue(ORDER);
    payWithCheckout.mockRejectedValue(new Error('Payment failed: Card declined'));
    render(<FundForm />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Pay ₹501' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Payment failed: Card declined');
    expect(call).toHaveBeenCalledTimes(1);
    expect(push).not.toHaveBeenCalled();
  });

  it('shows a server field error under the field', async () => {
    const user = userEvent.setup();
    const { ApiFieldError } = await import('@/lib/api');
    call.mockRejectedValue(new ApiFieldError({ phone: 'Enter a 10-digit mobile number' }));
    render(<FundForm />);
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Pay ₹501' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Contact number');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
