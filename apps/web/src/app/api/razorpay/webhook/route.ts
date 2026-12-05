import { after } from 'next/server';
import { loggable } from '@/server/errors';
import { handleRazorpayWebhook } from '@/server/handlers/razorpayWebhook';
import { deliverPendingMail } from '@/server/mail';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Razorpay → StepQ: marks Fund StepQ backings paid (see handleRazorpayWebhook). */
export async function POST(req: Request) {
  const res = await handleRazorpayWebhook(req);
  // Send the founder's alert this event queued (and retry earlier failures) after the response.
  after(() => deliverPendingMail().catch((e) => console.error('mail delivery', loggable(e))));
  return res;
}
