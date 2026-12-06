import { z } from 'zod';
import { honeypot, indianMobile, personName, requestId } from './fields';

export const AMOUNT_PRESETS = [101, 251, 501, 1001] as const;

export const backingInput = z.object({
  name: personName,
  phone: indianMobile,
  amount: z
    .number({ required_error: 'Enter an amount', invalid_type_error: 'Enter an amount' })
    .int('Enter a whole amount')
    .min(1, 'Enter an amount')
    .max(100000, 'Maximum is ₹1,00,000'),
  showOnWall: z.boolean(),
  website: honeypot,
  requestId,
});

export type BackingInput = z.infer<typeof backingInput>;

/** What Razorpay Checkout hands back after a successful payment, checked on the server. */
export const confirmBackingInput = z.object({
  orderId: z.string().regex(/^order_[A-Za-z0-9]{1,40}$/),
  paymentId: z.string().regex(/^pay_[A-Za-z0-9]{1,40}$/),
  signature: z.string().regex(/^[0-9a-fA-F]{64}$/),
});

export type ConfirmBackingInput = z.infer<typeof confirmBackingInput>;
