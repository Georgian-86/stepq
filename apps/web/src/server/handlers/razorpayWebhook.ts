import { query } from '../db';
import { loggable } from '../errors';
import { ensureCaptured, webhookSignatureOk, type RzpPayment } from '../razorpay';
import { markBackingPaid } from './backing';

type RzpEvent = {
  event: string;
  payload: { payment?: { entity: RzpPayment }; order?: { entity: { id: string } } };
};

const reply = (body: object, status = 200) => Response.json(body, { status });

/**
 * POST /api/razorpay/webhook: marks a Fund StepQ backing paid even when the backer closed the
 * page before Checkout handed back. Add it in Razorpay → Account & Settings → Webhooks with the URL
 * https://stepq.in/api/razorpay/webhook, a secret (also set as RAZORPAY_WEBHOOK_SECRET on
 * Vercel) and the events payment.authorized, payment.captured and order.paid. Events for
 * orders that aren't backings (the app's) are acknowledged and ignored.
 */
export async function handleRazorpayWebhook(req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > 200_000) return reply({ error: 'Too large' }, 413);
  if (!webhookSignatureOk(raw, req.headers.get('x-razorpay-signature'))) {
    return reply({ error: 'Bad signature' }, 401);
  }
  let e: RzpEvent;
  try {
    e = JSON.parse(raw) as RzpEvent;
  } catch {
    return reply({ error: 'Bad request' }, 400);
  }

  const payment = e.payload?.payment?.entity;
  const orderId = e.payload?.order?.entity.id ?? payment?.order_id;
  if (!payment || !orderId) return reply({ ok: true });
  if (!['payment.authorized', 'payment.captured', 'order.paid'].includes(e.event)) {
    return reply({ ok: true });
  }

  try {
    // Only touch Razorpay for one of our own orders: markBackingPaid answers false otherwise.
    const captured =
      payment.status === 'authorized' ? await capturedIfOurs(orderId, payment) : payment;
    if (captured.status === 'captured') await markBackingPaid(orderId, captured);
    return reply({ ok: true });
  } catch (err) {
    console.error('razorpay webhook', e.event, loggable(err));
    // A non-2xx answer makes Razorpay retry later.
    return reply({ error: 'Not processed' }, 500);
  }
}

async function capturedIfOurs(orderId: string, payment: RzpPayment): Promise<RzpPayment> {
  const { rowCount } = await query('select 1 from stepq.backings where razorpay_order_id = $1', [
    orderId,
  ]);
  return rowCount ? ensureCaptured(payment) : payment;
}
