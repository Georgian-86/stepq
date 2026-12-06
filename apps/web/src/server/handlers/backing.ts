import { newReference, wallName } from '@stepq/core';
import { backingInput, confirmBackingInput, type Api } from '@stepq/schemas';
import { transaction } from '../db';
import { env } from '../env';
import { ApiError } from '../errors';
import { queueMail } from '../mail';
import { once } from '../once';
import {
  checkoutSignatureOk,
  ensureCaptured,
  razorpay,
  razorpayKeys,
  type RzpOrder,
  type RzpPayment,
} from '../razorpay';
import { enforceRateLimit } from '../rateLimit';
import type { Ctx } from '../types';
import { parseOrThrow } from '../validate';

const istFormat = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata',
  dateStyle: 'medium',
  timeStyle: 'short',
});

const NOT_CONFIRMED =
  'We could not confirm this payment. If money left your account, write to connect@stepq.in.';

/**
 * Pay on /fund: records a pending backing and opens a Razorpay order for it, in one go (a
 * failed order leaves no row). The browser then pays the order in Razorpay Checkout.
 */
export async function recordBacking(data: unknown, ctx: Ctx): Promise<Api['recordBacking']['out']> {
  const input = parseOrThrow(backingInput, data);
  await enforceRateLimit(ctx.ip, 'backing', 10, 600);
  const { keyId } = razorpayKeys();

  const id = input.requestId;
  return once('backing', id, async (c) => {
    const reference = newReference();
    const order = await razorpay<RzpOrder>('POST', '/orders', {
      amount: input.amount * 100,
      currency: 'INR',
      receipt: reference,
      notes: { source: 'stepq.in/fund', backing_id: id, reference },
    });
    await c.query(
      `insert into stepq.backings
         (id, name, phone, amount, show_on_wall, reference, razorpay_order_id)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [id, input.name, input.phone, input.amount, input.showOnWall, reference, order.id],
    );
    return { reference, amount: input.amount, orderId: order.id, keyId };
  });
}

/**
 * Marks the backing for a Razorpay order as paid (verified, on the wall if they chose so) and
 * tells the founder, once. Returns false when the order isn't a Fund StepQ backing.
 */
export async function markBackingPaid(orderId: string, payment: RzpPayment): Promise<boolean> {
  return transaction(async (c) => {
    const { rows } = await c.query<{
      id: string;
      name: string;
      phone: string;
      amount: number;
      reference: string;
      show_on_wall: boolean;
      status: string;
      razorpay_payment_id: string | null;
    }>(
      `select id, name, phone, amount, reference, show_on_wall, status, razorpay_payment_id
         from stepq.backings where razorpay_order_id = $1 for update`,
      [orderId],
    );
    const b = rows[0];
    if (!b) return false;
    if (b.razorpay_payment_id) return true;
    if (payment.amount !== b.amount * 100 || payment.currency !== 'INR') {
      throw new Error(`Razorpay payment ${payment.id} does not match backing ${b.id}`);
    }
    await c.query(
      `update stepq.backings
          set razorpay_payment_id = $2,
              status = case when status = 'pending' then 'verified' else status end,
              verified_at = coalesce(verified_at, now()),
              wall_name = case when status = 'pending' and show_on_wall then $3 else wall_name end
        where id = $1`,
      [b.id, payment.id, wallName(b.name)],
    );
    await queueMail(c, {
      to: env.founderInbox(),
      subject: '',
      template: 'backingAlert',
      props: {
        name: b.name,
        phone: b.phone,
        amount: b.amount,
        reference: b.reference,
        paymentId: payment.id,
        paidAtIst: istFormat.format(new Date()),
        showOnWall: b.show_on_wall,
        adminUrl: `${env.siteUrl()}/admin`,
      },
    });
    return true;
  });
}

/**
 * After Checkout succeeds: checks Razorpay's signature, then asks Razorpay itself that the
 * payment is for this order and captured, before marking the backing paid. The webhook does
 * the same if the browser never gets here.
 */
export async function confirmBacking(
  data: unknown,
  ctx: Ctx,
): Promise<Api['confirmBacking']['out']> {
  const input = parseOrThrow(confirmBackingInput, data);
  await enforceRateLimit(ctx.ip, 'confirmBacking', 20, 600);
  if (!checkoutSignatureOk(input.orderId, input.paymentId, input.signature)) {
    throw new ApiError('permission-denied', NOT_CONFIRMED);
  }
  const payment = await ensureCaptured(
    await razorpay<RzpPayment>('GET', `/payments/${input.paymentId}`),
  );
  if (payment.order_id !== input.orderId || payment.status !== 'captured') {
    throw new ApiError('failed-precondition', NOT_CONFIRMED);
  }
  if (!(await markBackingPaid(input.orderId, payment))) {
    throw new ApiError('not-found', NOT_CONFIRMED);
  }
  return { amount: payment.amount / 100 };
}
