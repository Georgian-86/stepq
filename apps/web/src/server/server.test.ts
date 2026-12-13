// @vitest-environment node
/**
 * The API against a real Postgres. Needs TEST_DATABASE_URL (e.g. a local
 * postgres://postgres:postgres@127.0.0.1:5432/stepq_test); skipped without it. All server
 * tests live in this one file because they share that database.
 */
import { createHmac, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/* eslint-disable @typescript-eslint/no-explicit-any -- API replies are checked field by field below. */
const url = process.env.TEST_DATABASE_URL;
process.env.DATABASE_URL = url ?? '';
process.env.ACTION_SIGNING_SECRET = 'test-secret';
process.env.SITE_URL = 'https://stepq.test';
process.env.FOUNDER_INBOX = 'connect@stepq.in';
process.env.MAIL_TRANSPORT = '';
process.env.RAZORPAY_KEY_ID = 'rzp_test_KEY';
process.env.RAZORPAY_KEY_SECRET = 'rzp-test-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp-webhook-secret';
process.env.RAZORPAY_API_URL = 'https://rzp.test/v1';

/**
 * A stand-in for Razorpay's API (orders, payments, capture), answering fetches to
 * RAZORPAY_API_URL. `pay` plays the backer paying in Checkout and returns what Checkout hands
 * back, signed with the key secret.
 */
const rzp = {
  orders: new Map<string, { id: string; amount: number; currency: string; receipt: string }>(),
  payments: new Map<
    string,
    { id: string; amount: number; currency: string; status: string; order_id: string }
  >(),
  seq: 0,
  pay(orderId: string, opts: { status?: string; amount?: number } = {}) {
    const order = this.orders.get(orderId)!;
    const id = `pay_T${++this.seq}`;
    const p = {
      id,
      amount: opts.amount ?? order.amount,
      currency: 'INR',
      status: opts.status ?? 'captured',
      order_id: orderId,
    };
    this.payments.set(id, p);
    const signature = createHmac('sha256', 'rzp-test-secret')
      .update(`${orderId}|${id}`)
      .digest('hex');
    return { orderId, paymentId: id, signature, payment: p };
  },
};
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  if (!url.startsWith('https://rzp.test/v1/')) return realFetch(input, init);
  const auth = new Headers(init?.headers).get('authorization');
  if (auth !== `Basic ${Buffer.from('rzp_test_KEY:rzp-test-secret').toString('base64')}`) {
    return Response.json({ error: { description: 'Authentication failed' } }, { status: 401 });
  }
  const path = url.slice('https://rzp.test/v1'.length);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  if (init?.method === 'POST' && path === '/orders') {
    const order = { id: `order_T${++rzp.seq}`, ...body };
    rzp.orders.set(order.id, order);
    return Response.json(order);
  }
  const m = /^\/payments\/([^/]+)(\/capture)?$/.exec(path);
  const p = m && rzp.payments.get(m[1]!);
  if (!p) return Response.json({ error: { description: 'Not found' } }, { status: 400 });
  if (m![2]) p.status = 'captured';
  return Response.json(p);
}) as typeof fetch;

const { closeDb, query, transaction } = await import('./db');
const { handleCall } = await import('./http');
const { deliverPendingMail, setMailTransport, MAX_ATTEMPTS } = await import('./mail');
const { runLifecycleEmails } = await import('./email/lifecycle');
const { signToken } = await import('./signedToken');
const { GET: resumeGET } = await import('../app/api/resume/route');
const { GET: statsGET } = await import('../app/api/public/stats/route');
const { GET: backersGET } = await import('../app/api/public/backers/route');
const { POST: chunkPOST } = await import('../app/api/chunk/route');
const {
  addAdmin,
  asAdmin,
  asUser,
  countRows,
  deleteAdmin,
  isAdmin,
  listTables,
  readAdmin,
  readFacets,
  readOverview,
  readSite,
  readRow,
  readTable,
  readResume,
  removeAdmin,
  setStatus,
  tableExport,
  updateAdmin,
} = await import('./admin/data');
const { POST: trackPOST } = await import('../app/api/track/route');
const { POST: consentPOST } = await import('../app/api/consent/route');
const { handleRazorpayWebhook } = await import('./handlers/razorpayWebhook');

/** Sends a Razorpay webhook event, signed with the webhook secret unless told otherwise. */
async function webhook(event: string, payment: object, signature?: string) {
  const raw = JSON.stringify({ event, payload: { payment: { entity: payment } } });
  const res = await handleRazorpayWebhook(
    new Request('https://stepq.test/api/razorpay/webhook', {
      method: 'POST',
      headers: {
        'x-razorpay-signature':
          signature ?? createHmac('sha256', 'rzp-webhook-secret').update(raw).digest('hex'),
      },
      body: raw,
    }),
  );
  return res.status;
}

let ipSeq = 0;
/** Each call gets a fresh IP unless one is given, so rate limits only bite where tested. */
async function api(name: string, data: unknown, ip = `10.0.${ipSeq >> 8}.${ipSeq++ & 255}`) {
  const res = await handleCall(
    name,
    new Request(`https://stepq.test/api/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': `9.9.9.9, ${ip}` },
      body: JSON.stringify(data),
    }),
  );
  return { status: res.status, body: (await res.json()) as { result?: any; error?: any } };
}
async function ok(name: string, data: unknown, ip?: string) {
  const r = await api(name, data, ip);
  if (r.status !== 200) throw new Error(`${name}: ${JSON.stringify(r.body)}`);
  return r.body.result;
}

type Mail = {
  to_addr: string;
  template: string;
  props: any;
  reply_to: string | null;
  status: string;
  attempts: number;
};
const mails = async (template?: string) =>
  (
    await query<Mail>(
      `select * from stepq.mail ${template ? 'where template = $1' : ''} order by id`,
      template ? [template] : [],
    )
  ).rows;
const tokenOf = (link: string) => new URL(link).searchParams.get('token')!;

const join = (over: Record<string, unknown> = {}) => ({
  name: 'Riya Sharma',
  email: 'riya@gmail.com',
  gender: 'female',
  ageGroup: '25_34',
  country: 'India',
  website: '',
  requestId: randomUUID(),
  ...over,
});
const backing = (over: Record<string, unknown> = {}) => ({
  name: 'Riya Sharma',
  phone: '9876543210',
  amount: 501,
  showOnWall: true,
  website: '',
  requestId: randomUUID(),
  ...over,
});
const ambassador = (over: Record<string, unknown> = {}) => ({
  name: 'Riya Sharma',
  email: 'riya@gmail.com',
  phone: '9876543210',
  city: 'Mumbai',
  instagram: '@Riya.Walks',
  followers: '1k_10k',
  collegeOrCompany: 'St. Xavier’s College',
  plan: 'I will organise weekend walks with my friends.',
  agreedToTerms: true,
  website: '',
  requestId: randomUUID(),
  ...over,
});
const founder = (over: Record<string, unknown> = {}) => ({
  name: 'Riya Sharma',
  email: 'riya@gmail.com',
  phone: '98765 43210',
  topic: 'partnership',
  message: 'We run a college in Pune.\nCan we talk?',
  website: '',
  requestId: randomUUID(),
  ...over,
});
const fixture = (n: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${n}`, import.meta.url)));
const team = (bytes: Buffer, over: Record<string, unknown> = {}) => ({
  name: 'Aarav Mehta',
  email: 'aarav@gmail.com',
  phone: '9876543210',
  role: 'legal',
  why: 'I love building calm, useful products.',
  resume: { fileName: 'resume.pdf', base64: bytes.toString('base64') },
  website: '',
  requestId: randomUUID(),
  ...over,
});

describe.skipIf(!url)('API on Postgres', () => {
  beforeAll(async () => {
    await closeDb();
    const pg = await import('pg');
    const c = new pg.default.Client({ connectionString: url });
    await c.connect();
    await c.query('drop schema if exists stepq cascade');
    await c.end();
  });
  beforeEach(async () => {
    setMailTransport(undefined);
    await query(`truncate stepq.waitlist, stepq.team_applications, stepq.ambassador_applications,
      stepq.backings, stepq.founder_messages, stepq.mail, stepq.rate_limits, stepq.requests, stepq.chunks,
      stepq.site_events`);
    await query('update stepq.stats set waitlist_count = 0');
  });
  afterAll(() => closeDb());

  describe('waitlist', () => {
    it('joins with sequential positions and a live count', async () => {
      const a = await ok('joinWaitlist', join());
      expect(a).toMatchObject({ status: 'joined', position: 1, email: 'riya@gmail.com' });
      expect(a.reserveToken).toBeTruthy();
      const b = await ok('joinWaitlist', join({ email: 'sam@gmail.com' }));
      expect(b).toMatchObject({ status: 'joined', position: 2 });
      expect(await (await statsGET()).json()).toEqual({ waitlistCount: 2 });
      const { rows } = await query<{ country: string }>(
        'select country from stepq.waitlist where email = $1',
        ['riya@gmail.com'],
      );
      expect(rows[0]!.country).toBe('India');
    });

    it('concurrent joins get unique, gap-free positions', async () => {
      const rs = await Promise.all(
        Array.from({ length: 8 }, (_, i) => ok('joinWaitlist', join({ email: `p${i}@gmail.com` }))),
      );
      expect(rs.map((r) => r.position).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    });

    it('a differently-cased email is existing and gets the reserve link by mail', async () => {
      await ok('joinWaitlist', join());
      const again = await ok('joinWaitlist', join({ email: ' Riya@Gmail.com ' }));
      expect(again).toEqual({ status: 'existing', position: 1, email: 'riya@gmail.com' });
      const [m] = await mails('reserveLink');
      expect(m).toMatchObject({ to_addr: 'riya@gmail.com', status: 'queued' });
      expect(m!.props).toMatchObject({ firstName: 'Riya', position: 1 });
      expect(m!.props.reserveUrl).toMatch(/^https:\/\/stepq\.test\/\?modal=reserve&token=/);
      expect(await (await statsGET()).json()).toEqual({ waitlistCount: 1 });
    });

    it('no reserve-link mail once a username is reserved', async () => {
      const a = await ok('joinWaitlist', join());
      await ok('reserveUsername', { username: 'riya.walks', reserveToken: a.reserveToken });
      await ok('joinWaitlist', join());
      expect(await mails('reserveLink')).toHaveLength(0);
    });

    it('is idempotent on requestId', async () => {
      const d = join();
      const a = await ok('joinWaitlist', d);
      const b = await ok('joinWaitlist', d);
      expect(b).toEqual(a);
      expect(await (await statsGET()).json()).toEqual({ waitlistCount: 1 });
    });

    it('rejects a filled honeypot with field details', async () => {
      const r = await api('joinWaitlist', join({ website: 'spam' }));
      expect(r.status).toBe(400);
      expect(r.body.error.code).toBe('invalid-argument');
      expect(r.body.error.details.fields).toHaveProperty('website');
    });

    it('rate limits joins at 10 per window per IP, using the rightmost hop', async () => {
      for (let i = 0; i < 10; i++)
        await ok('joinWaitlist', join({ email: `r${i}@gmail.com` }), '7.7.7.7');
      const r = await api('joinWaitlist', join({ email: 'r10@gmail.com' }), '7.7.7.7');
      expect(r.status).toBe(429);
      expect(r.body.error).toMatchObject({ code: 'resource-exhausted' });
      await ok('joinWaitlist', join({ email: 'other@gmail.com' }), '7.7.7.8');
    });

    it('checkUsername reports invalid, reserved, taken and available', async () => {
      const a = await ok('joinWaitlist', join());
      await ok('reserveUsername', { username: 'Riya.Walks', reserveToken: a.reserveToken });
      expect(await ok('checkUsername', { username: 'a' })).toEqual({
        available: false,
        reason: 'invalid',
      });
      expect(await ok('checkUsername', { username: 'admin' })).toEqual({
        available: false,
        reason: 'reserved',
      });
      expect(await ok('checkUsername', { username: 'riya.walks' })).toEqual({
        available: false,
        reason: 'taken',
      });
      expect(await ok('checkUsername', { username: 'sam.walks' })).toEqual({ available: true });
    });

    it('reserveUsername: once per entry; a taken name is a field error', async () => {
      const a = await ok('joinWaitlist', join());
      const b = await ok('joinWaitlist', join({ email: 'sam@gmail.com' }));
      expect(
        await ok('reserveUsername', { username: 'Riya.Walks', reserveToken: a.reserveToken }),
      ).toEqual({
        username: 'riya.walks',
      });
      const again = await api('reserveUsername', {
        username: 'other',
        reserveToken: a.reserveToken,
      });
      expect(again.body.error).toEqual({
        code: 'failed-precondition',
        message: 'You already reserved @riya.walks',
      });
      const clash = await api('reserveUsername', {
        username: 'riya.walks',
        reserveToken: b.reserveToken,
      });
      expect(clash.body.error).toMatchObject({
        code: 'already-exists',
        details: { fields: { username: 'Taken. Try another.' } },
      });
    });

    it('two concurrent reserves of one name: exactly one wins', async () => {
      const a = await ok('joinWaitlist', join());
      const b = await ok('joinWaitlist', join({ email: 'sam@gmail.com' }));
      const rs = await Promise.all([
        api('reserveUsername', { username: 'walker', reserveToken: a.reserveToken }),
        api('reserveUsername', { username: 'walker', reserveToken: b.reserveToken }),
      ]);
      expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
    });

    it('rejects an expired or malformed reserve token', async () => {
      const a = await ok('joinWaitlist', join());
      const [, id] = [
        0,
        JSON.parse(Buffer.from(a.reserveToken.split('.')[0], 'base64url').toString()).id,
      ];
      const expired = signToken({ k: 'reserve', id, exp: Date.now() - 1 });
      for (const reserveToken of [expired, 'junk', `${a.reserveToken}x`]) {
        const r = await api('reserveUsername', { username: 'riya.walks', reserveToken });
        expect(r.body.error).toEqual({
          code: 'permission-denied',
          message: 'This link is not valid.',
        });
      }
    });
  });

  describe('backing and the wall (Razorpay)', () => {
    /** Pay → Checkout → confirm, as the Fund StepQ page does. */
    async function payAndConfirm(over: Record<string, unknown> = {}) {
      const order = await ok('recordBacking', backing(over));
      const { payment, ...paid } = rzp.pay(order.orderId);
      await ok('confirmBacking', paid);
      return { order, payment };
    }
    const row = async () =>
      (
        await query<any>(
          'select status, wall_name, razorpay_order_id, razorpay_payment_id from stepq.backings',
        )
      ).rows[0];

    it('records a pending backing with a Razorpay order for the amount, and no mail yet', async () => {
      const r = await ok('recordBacking', backing());
      expect(r).toEqual({
        reference: expect.stringMatching(/^[A-Z0-9]+/),
        amount: 501,
        orderId: expect.stringMatching(/^order_/),
        keyId: 'rzp_test_KEY',
      });
      expect(r).not.toHaveProperty('upiLink');
      expect(rzp.orders.get(r.orderId)).toMatchObject({
        amount: 50100,
        currency: 'INR',
        receipt: r.reference,
      });
      expect(await row()).toMatchObject({
        status: 'pending',
        razorpay_order_id: r.orderId,
        razorpay_payment_id: null,
      });
      expect(await mails('backingAlert')).toHaveLength(0);
    });

    it('is idempotent on requestId (same order, one row)', async () => {
      const d = backing();
      const a = await ok('recordBacking', d);
      expect(await ok('recordBacking', d)).toEqual(a);
      expect((await query('select 1 from stepq.backings')).rowCount).toBe(1);
    });

    it('confirming a paid order verifies it once (even concurrently) and alerts the founder', async () => {
      const order = await ok('recordBacking', backing());
      const { payment, ...paid } = rzp.pay(order.orderId);
      const results = await Promise.all([ok('confirmBacking', paid), ok('confirmBacking', paid)]);
      expect(results).toEqual([{ amount: 501 }, { amount: 501 }]);
      expect(await ok('confirmBacking', paid)).toEqual({ amount: 501 });
      expect(await row()).toMatchObject({
        status: 'verified',
        wall_name: 'Riya S.',
        razorpay_payment_id: payment.id,
      });
      const alerts = await mails('backingAlert');
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({ to_addr: 'connect@stepq.in' });
      expect(alerts[0]!.props).toMatchObject({
        name: 'Riya Sharma',
        amount: 501,
        reference: order.reference,
        paymentId: payment.id,
        showOnWall: true,
        adminUrl: 'https://stepq.test/admin',
      });
      const wall = (await (await backersGET()).json()) as { names: string[] };
      expect(wall.names).toEqual(['Riya S.']);
    });

    it('captures an authorized payment before marking it paid', async () => {
      const order = await ok('recordBacking', backing());
      const { payment, ...paid } = rzp.pay(order.orderId, { status: 'authorized' });
      await ok('confirmBacking', paid);
      expect(payment.status).toBe('captured');
      expect((await row()).status).toBe('verified');
    });

    it('refuses a bad signature, another order, a wrong amount or an unpaid payment', async () => {
      const order = await ok('recordBacking', backing());
      const other = await ok('recordBacking', backing({ name: 'Sam Rao' }));
      const { signature, paymentId } = rzp.pay(order.orderId);
      const paid = { orderId: order.orderId, paymentId, signature };

      const bad = await api('confirmBacking', { ...paid, signature: 'b'.repeat(64) });
      expect(bad.status).toBe(403);
      expect(bad.body.error.message).toMatch(/could not confirm this payment/);

      // A real payment for one order can't be passed off as paying another.
      const otherPaid = rzp.pay(other.orderId);
      const swapped = await api('confirmBacking', {
        orderId: order.orderId,
        paymentId: otherPaid.paymentId,
        signature: otherPaid.signature,
      });
      expect(swapped.status).toBe(403);

      const short = rzp.pay(order.orderId, { amount: 100 });
      expect((await api('confirmBacking', { ...short, payment: undefined })).status).toBe(500);

      const failed = rzp.pay(order.orderId, { status: 'failed' });
      expect((await api('confirmBacking', { ...failed, payment: undefined })).status).toBe(412);

      const { rows } = await query<{ status: string }>(
        'select status from stepq.backings order by created_at',
      );
      expect(rows.map((r) => r.status)).toEqual(['pending', 'pending']);
      expect(await mails('backingAlert')).toHaveLength(0);
    });

    it('the webhook marks a backing paid when the page never confirmed it', async () => {
      const order = await ok('recordBacking', backing());
      const { payment } = rzp.pay(order.orderId);
      expect(await webhook('payment.captured', payment, 'c'.repeat(64))).toBe(401);
      expect((await row()).status).toBe('pending');

      expect(await webhook('payment.captured', payment)).toBe(200);
      expect(await webhook('order.paid', payment)).toBe(200);
      expect(await row()).toMatchObject({ status: 'verified', razorpay_payment_id: payment.id });
      expect(await mails('backingAlert')).toHaveLength(1);

      // Then the page confirms too: nothing changes.
      await ok('confirmBacking', {
        orderId: order.orderId,
        paymentId: payment.id,
        signature: createHmac('sha256', 'rzp-test-secret')
          .update(`${order.orderId}|${payment.id}`)
          .digest('hex'),
      });
      expect(await mails('backingAlert')).toHaveLength(1);
    });

    it("the webhook ignores orders that are not backings (the app's)", async () => {
      const appPayment = {
        id: 'pay_APP',
        amount: 9900,
        currency: 'INR',
        status: 'authorized',
        order_id: 'order_APP',
      };
      expect(await webhook('payment.authorized', appPayment)).toBe(200);
      expect(appPayment.status).toBe('authorized');
      expect(await webhook('payment.captured', { ...appPayment, status: 'captured' })).toBe(200);
    });

    it('keeps opted-out backers off the wall and lists others in payment order', async () => {
      await payAndConfirm({ name: 'Asha Iyer' });
      await payAndConfirm({ name: 'Hidden Person', showOnWall: false });
      await payAndConfirm({ name: 'Sam Rao' });
      const wall = (await (await backersGET()).json()) as { names: string[] };
      expect(wall.names.map((n) => n.split(' ')[0])).toEqual(['Asha', 'Sam']);
    });

    it('without Razorpay keys, Pay says payments are unavailable and saves nothing', async () => {
      const keep = process.env.RAZORPAY_KEY_SECRET;
      delete process.env.RAZORPAY_KEY_SECRET;
      try {
        const r = await api('recordBacking', backing());
        expect(r.status).toBe(412);
        expect(r.body.error.message).toBe(
          'Payments are not available right now. Please try again later.',
        );
      } finally {
        process.env.RAZORPAY_KEY_SECRET = keep;
      }
      expect((await query('select 1 from stepq.backings')).rowCount).toBe(0);
    });

    it('older emailed verify links (UPI backings) still describe and verify once', async () => {
      const order = await ok('recordBacking', backing());
      const { rows } = await query<{ id: string }>('select id::text from stepq.backings');
      const token = signToken({
        k: 'verifyBacking',
        id: rows[0]!.id,
        exp: Date.now() + 60_000,
      });
      expect(await ok('describeAction', { token })).toEqual({
        kind: 'verifyBacking',
        summary: `Verify ₹501 from Riya S. (ref ${order.reference})?`,
        done: false,
      });
      await ok('confirmAction', { token });
      expect((await ok('describeAction', { token })).done).toBe(true);
    });
  });

  describe('ambassador', () => {
    it('stores a pending application, alerts the founder with replyTo, approves once', async () => {
      expect(await ok('submitAmbassador', ambassador())).toEqual({ firstName: 'Riya' });
      const [alert] = await mails('ambassadorAlert');
      expect(alert).toMatchObject({ to_addr: 'connect@stepq.in', reply_to: 'riya@gmail.com' });
      expect(alert!.props).toMatchObject({
        city: 'Mumbai',
        instagramUrl: expect.stringContaining('instagram.com/'),
      });
      const token = tokenOf(alert!.props.approveUrl);
      expect(await ok('describeAction', { token })).toEqual({
        kind: 'approveAmbassador',
        summary: 'Approve Riya Sharma (Mumbai) as an ambassador?',
        done: false,
      });
      await Promise.all([ok('confirmAction', { token }), ok('confirmAction', { token })]);
      const approved = await mails('ambassadorApproved');
      expect(approved).toHaveLength(1);
      expect(approved[0]).toMatchObject({
        to_addr: 'riya@gmail.com',
        props: { firstName: 'Riya', city: 'Mumbai' },
      });
    });

    it('rejects reserve tokens, junk, expired tokens and unknown applications', async () => {
      const id = randomUUID();
      const cases = [
        [signToken({ k: 'reserve', id, exp: Date.now() + 60_000 }), 'permission-denied'],
        ['junk', 'permission-denied'],
        [signToken({ k: 'approveAmbassador', id, exp: Date.now() - 1 }), 'permission-denied'],
        [signToken({ k: 'approveAmbassador', id, exp: Date.now() + 60_000 }), 'not-found'],
      ] as const;
      for (const [token, code] of cases) {
        expect((await api('confirmAction', { token })).body.error.code).toBe(code);
      }
    });

    it('rate limits submissions at 5 per window', async () => {
      for (let i = 0; i < 5; i++) await ok('submitAmbassador', ambassador(), '6.6.6.6');
      expect((await api('submitAmbassador', ambassador(), '6.6.6.6')).status).toBe(429);
    });
  });

  describe('founder message', () => {
    it('stores it and alerts the founder, replying to the sender; idempotent', async () => {
      const d = founder();
      expect(await ok('sendFounderMessage', d)).toEqual({ firstName: 'Riya' });
      await ok('sendFounderMessage', d);
      const ms = await mails('founderMessage');
      expect(ms).toHaveLength(1);
      expect(ms[0]).toMatchObject({ to_addr: 'connect@stepq.in', reply_to: 'riya@gmail.com' });
      expect(ms[0]!.props).toMatchObject({ topicLabel: expect.any(String), message: d.message });
      const receipt = await mails('messageReceived');
      expect(receipt).toHaveLength(1);
      expect(receipt[0]).toMatchObject({ to_addr: 'riya@gmail.com', reply_to: 'connect@stepq.in' });
    });

    it('accepts an empty phone and omits it from the mail', async () => {
      await ok('sendFounderMessage', founder({ phone: '' }));
      expect((await mails('founderMessage'))[0]!.props).not.toHaveProperty('phone');
    });
  });

  describe('team application', () => {
    it('stores the PDF and alerts the founder with a working, signed résumé link', async () => {
      const pdf = fixture('resume.pdf');
      expect(await ok('submitTeamApplication', team(pdf))).toEqual({ firstName: 'Aarav' });
      const [m] = await mails('teamApplicationAlert');
      expect(m).toMatchObject({ to_addr: 'connect@stepq.in', reply_to: 'aarav@gmail.com' });
      const [receipt] = await mails('applicationReceived');
      expect(receipt).toMatchObject({ to_addr: 'aarav@gmail.com', props: { kind: 'team' } });
      const link = m!.props.resumeUrl as string;
      expect(link).toMatch(/^https:\/\/stepq\.test\/api\/resume\?token=/);
      const res = await resumeGET(new Request(link));
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('application/pdf');
      expect(Buffer.from(await res.arrayBuffer()).equals(pdf)).toBe(true);
      expect((await resumeGET(new Request(`${link}x`))).status).toBe(403);
    });

    it('rejects a fake PDF, an empty file and invalid base64 on the resume field', async () => {
      const bad = [
        team(fixture('fake.pdf')),
        team(Buffer.alloc(0)),
        { ...team(fixture('resume.pdf')), resume: { fileName: 'r.pdf', base64: '%%%notbase64' } },
      ];
      for (const d of bad) {
        const r = await api('submitTeamApplication', d);
        expect(r.status).toBe(400);
        expect(r.body.error.details.fields.resume).toBeTruthy();
      }
    });

    it('a 5 MB résumé goes up in chunks and is reassembled', async () => {
      const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5 * 1024 * 1024 - 9, 7)]);
      const body = JSON.stringify(team(pdf));
      const id = randomUUID();
      const size = 3_000_000;
      const total = Math.ceil(body.length / size);
      expect(total).toBe(3);
      for (let index = 0; index < total; index++) {
        const res = await chunkPOST(
          new Request('https://stepq.test/api/chunk', {
            method: 'POST',
            body: JSON.stringify({
              id,
              index,
              total,
              part: body.slice(index * size, (index + 1) * size),
            }),
          }),
        );
        expect(res.status).toBe(200);
      }
      const res = await handleCall(
        'submitTeamApplication',
        new Request('https://stepq.test/api/submitTeamApplication', {
          method: 'POST',
          headers: { 'x-stepq-chunks': `${id}:${total}` },
        }),
      );
      expect(await res.json()).toEqual({ result: { firstName: 'Aarav' } });
      const { rows } = await query<{ n: number }>(
        'select length(resume) as n from stepq.team_applications',
      );
      expect(rows[0]!.n).toBe(pdf.length);
      expect((await query('select 1 from stepq.chunks')).rowCount).toBe(0);
    });
  });

  describe('mail delivery', () => {
    it('sends queued mail once, rendered, with the right recipient and reply-to', async () => {
      const sent: { to: string; subject: string; html: string; replyTo?: string }[] = [];
      setMailTransport(async (m) => void sent.push(m));
      await ok('sendFounderMessage', founder());
      // The founder's alert, then the sender's receipt.
      expect(await deliverPendingMail()).toBe(2);
      expect(await deliverPendingMail()).toBe(0);
      expect(sent).toHaveLength(2);
      expect(sent[0]).toMatchObject({ to: 'connect@stepq.in', replyTo: 'riya@gmail.com' });
      expect(sent[0]!.subject).toBeTruthy();
      expect(sent[0]!.html).toContain('Pune');
      expect(sent[1]).toMatchObject({ to: 'riya@gmail.com', replyTo: 'connect@stepq.in' });
      expect(sent[1]!.subject).toBe('We got your message, Riya');
      expect((await mails())[0]).toMatchObject({ status: 'sent', attempts: 1 });
    });

    it('a failing send stays queued for a retry, then gives up after MAX_ATTEMPTS', async () => {
      setMailTransport(async () => {
        throw new Error('smtp down');
      });
      await ok('sendFounderMessage', founder());
      await deliverPendingMail();
      expect((await mails())[0]).toMatchObject({ status: 'queued', attempts: 1 });
      // Not retried immediately, nor 4 minutes later; 6 minutes later it is.
      await deliverPendingMail();
      expect((await mails())[0]!.attempts).toBe(1);
      await query(`update stepq.mail set updated_at = now() - interval '4 minutes'`);
      await deliverPendingMail();
      expect((await mails())[0]!.attempts).toBe(1);
      await query(`update stepq.mail set updated_at = now() - interval '6 minutes'`);
      await deliverPendingMail();
      expect((await mails())[0]!.attempts).toBe(2);
      await query(`update stepq.mail set attempts = $1, updated_at = now() - interval '1 day'`, [
        MAX_ATTEMPTS - 1,
      ]);
      await deliverPendingMail();
      expect((await mails())[0]).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS });
    });

    it('with no transport configured, mail stays queued', async () => {
      setMailTransport(null);
      await ok('sendFounderMessage', founder());
      expect(await deliverPendingMail()).toBe(0);
      expect((await mails())[0]).toMatchObject({ status: 'queued', attempts: 0 });
    });
  });

  describe('http', () => {
    it('unknown endpoints are 404 and cross-site posts are refused', async () => {
      expect((await api('dropTables', {})).status).toBe(404);
      const res = await handleCall(
        'checkUsername',
        new Request('https://stepq.test/api/checkUsername', {
          method: 'POST',
          headers: { origin: 'https://evil.example', host: 'stepq.test' },
          body: JSON.stringify({ username: 'x' }),
        }),
      );
      expect(res.status).toBe(403);
    });

    it('tables are not reachable through Supabase’s public REST roles (RLS on)', async () => {
      const { rows } = await query<{ relname: string; relrowsecurity: boolean }>(
        `select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'stepq' and c.relkind = 'r'`,
      );
      expect(rows.length).toBeGreaterThanOrEqual(10);
      expect(rows.every((r) => r.relrowsecurity)).toBe(true);
    });
  });

  describe('admin dashboard (RLS)', () => {
    const admin = { id: randomUUID(), email: 'admin@stepq.in' };
    const stranger = { id: randomUUID(), email: 'someone@gmail.com' };
    beforeEach(async () => {
      await isAdmin(admin); // creates stepq.admins and the policies
      await query('delete from stepq.admins');
      await query('insert into stepq.admins (user_id, email) values ($1, $2)', [
        admin.id,
        admin.email,
      ]);
    });

    it('only users listed in stepq.admins are admins', async () => {
      expect(await isAdmin(admin)).toBe(true);
      expect(await isAdmin(stranger)).toBe(false);
      let ran = false;
      const read = async () => {
        ran = true;
        return 'rows';
      };
      expect(await asAdmin(stranger, read)).toBeNull();
      expect(ran).toBe(false);
      expect(await asAdmin(admin, read)).toBe('rows');
    });

    it('a signed-in non-admin sees no rows in any table', async () => {
      await ok('joinWaitlist', join());
      await ok('sendFounderMessage', founder());
      const tables = await asUser(stranger, listTables);
      expect(tables.length).toBeGreaterThan(5);
      expect(tables.every((t) => t.count === 0)).toBe(true);
      expect((await asUser(stranger, (c) => readTable(c, 'waitlist'))).total).toBe(0);
    });

    it('cannot write, even as an admin', async () => {
      await expect(
        asUser(admin, (c) =>
          c.query(`insert into stepq.admins (user_id, email) values ($1, 'x@y.z')`, [stranger.id]),
        ),
      ).rejects.toThrow(/permission denied/);
    });

    it('an admin sees every table, new ones included, with their rows', async () => {
      await ok('joinWaitlist', join());
      await ok('sendFounderMessage', founder());
      await query('create table if not exists stepq.later_table (id int primary key, note text)');
      await query(`insert into stepq.later_table values (1, 'hi') on conflict do nothing`);
      try {
        // A new table is covered once the admin SQL runs again (next server start).
        await query((await import('./admin/schema')).ADMIN_SQL);
        const tables = await asUser(admin, listTables);
        const byName = Object.fromEntries(tables.map((t) => [t.name, t]));
        expect(tables[0]!.name).toBe('waitlist');
        expect(byName.waitlist!.count).toBe(1);
        expect(byName.founder_messages).toMatchObject({ label: 'Colab reqs', count: 1 });
        expect(byName.later_table).toMatchObject({ label: 'later_table', count: 1 });
        expect(byName.rate_limits!.internal).toBe(true);
      } finally {
        await query('drop table stepq.later_table');
      }
    });

    it('reads pages with search, shows files as sizes, exports CSV and résumés', async () => {
      await ok('joinWaitlist', join());
      await ok('joinWaitlist', join({ name: 'Kabir Rao', email: 'kabir@gmail.com' }));
      await ok('submitTeamApplication', team(fixture('resume.pdf')));
      await asUser(admin, async (c) => {
        const all = await readTable(c, 'waitlist');
        expect(all.total).toBe(2);
        expect(all.rows[0]![all.columns.findIndex((col) => col.name === 'name')]).toBe('Kabir Rao');
        const found = await readTable(c, 'waitlist', { search: 'kabir@' });
        expect(found.total).toBe(1);
        expect((await readTable(c, 'waitlist', { search: '%' })).total).toBe(0);

        const apps = await readTable(c, 'team_applications');
        const resume = apps.rows[0]![apps.columns.findIndex((col) => col.name === 'resume')];
        expect(resume).toMatch(/^\d+ (B|KB|MB) file$/);
        const file = await readResume(c, apps.ids[0]!);
        expect(file!.resume.equals(fixture('resume.pdf'))).toBe(true);

        const csv = await tableExport(c, 'waitlist');
        expect(csv.split('\r\n')[0]).toContain('name,email');
        expect(csv).toContain('kabir@gmail.com');
        await expect(readTable(c, 'nope"; drop table x; --')).rejects.toThrow('No such table');
      });
      expect(await asUser(stranger, (c) => readResume(c, randomUUID()))).toBeNull();
    });

    it('filters, sorts and counts filter values; never trusts column names', async () => {
      await ok('joinWaitlist', join());
      await ok(
        'joinWaitlist',
        join({ name: 'Kabir Rao', email: 'kabir@gmail.com', gender: 'male' }),
      );
      await ok('joinWaitlist', join({ name: 'Ananya Iyer', email: 'ananya@gmail.com' }));
      await asUser(admin, async (c) => {
        const women = await readTable(c, 'waitlist', { filters: { gender: 'female' } });
        expect(women.total).toBe(2);
        const byName = await readTable(c, 'waitlist', { sort: 'name', dir: 'asc' });
        const name = byName.columns.findIndex((col) => col.name === 'name');
        expect(byName.rows.map((r) => r[name])).toEqual([
          'Ananya Iyer',
          'Kabir Rao',
          'Riya Sharma',
        ]);
        // Unknown columns in filters and sorts are ignored, not interpolated.
        const odd = await readTable(c, 'waitlist', {
          filters: { "x\" = '' or true; --": 'y' },
          sort: 'name; drop table stepq.waitlist',
        });
        expect(odd.total).toBe(3);
        const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        expect((await readTable(c, 'waitlist', { from: today, to: today })).total).toBe(3);
        expect((await readTable(c, 'waitlist', { to: '2020-01-01' })).total).toBe(0);
        const facets = await readFacets(c, 'waitlist', ['gender'], { filters: { gender: 'male' } });
        expect(facets.gender).toEqual([
          { value: 'female', count: 2 },
          { value: 'male', count: 1 },
        ]);
        // Several menus in one query: each counts the rows the other filters leave.
        const both = await readFacets(c, 'waitlist', ['gender', 'age_group', 'nope'], {
          filters: { gender: 'male' },
        });
        expect(Object.keys(both)).toEqual(['gender', 'age_group']);
        expect(both.gender).toEqual(facets.gender);
        expect(both.age_group!.reduce((n, f) => n + f.count, 0)).toBe(1);
        const row = await readRow(c, 'waitlist', women.ids[0]!);
        expect(row!.values).toContain('ananya@gmail.com');
      });
    });

    it('downloads chosen columns of filtered rows as CSV or JSON', async () => {
      await ok('joinWaitlist', join());
      await ok(
        'joinWaitlist',
        join({ name: 'Kabir Rao', email: 'kabir@gmail.com', gender: 'male' }),
      );
      await asUser(admin, async (c) => {
        const csv = await tableExport(c, 'waitlist', {
          columns: ['name', 'email'],
          filters: { gender: 'male' },
        });
        expect(csv).toBe('name,email\r\nKabir Rao,kabir@gmail.com\r\n');
        const json = JSON.parse(
          await tableExport(c, 'waitlist', { columns: ['name'], format: 'json' }),
        );
        expect(json).toEqual([{ name: 'Kabir Rao' }, { name: 'Riya Sharma' }]);
        await expect(tableExport(c, 'waitlist', { columns: ['nope'] })).rejects.toThrow(
          'Pick at least one column.',
        );
      });
    });

    it('admins set statuses; only listed values, only admins, side effects once', async () => {
      await ok('submitTeamApplication', team(fixture('resume.pdf')));
      await ok('submitAmbassador', ambassador());
      await ok('recordBacking', backing({ name: 'riya sharma' }));
      const one = async (sql: string, params: unknown[] = []) =>
        (await query<any>(sql, params)).rows[0]!;
      const { id: appId } = await one('select id::text from stepq.team_applications');
      const { id: ambId } = await one('select id::text from stepq.ambassador_applications');
      const { id: backId } = await one('select id::text from stepq.backings');
      const { id: mailId } = await one('select id::text from stepq.mail limit 1');

      expect((await one('select status from stepq.team_applications')).status).toBe(
        'pending_review',
      );
      await asUser(admin, (c) => setStatus(c, 'team_applications', appId, 'waiting_confirmation'));
      expect((await one('select status from stepq.team_applications')).status).toBe(
        'waiting_confirmation',
      );
      await expect(
        asUser(admin, (c) => setStatus(c, 'team_applications', appId, 'hired')),
      ).rejects.toThrow('Unknown status.');
      await expect(asUser(admin, (c) => setStatus(c, 'waitlist', appId, 'x'))).rejects.toThrow(
        'That status cannot be changed here.',
      );
      await expect(
        asUser(admin, (c) => setStatus(c, 'team_applications', randomUUID(), 'contacted')),
      ).rejects.toThrow('That record no longer exists.');
      await expect(
        asUser(stranger, (c) => setStatus(c, 'team_applications', appId, 'rejected')),
      ).rejects.toThrow('Only admins can change statuses.');
      // The function is the only write path: the table itself stays read-only for admins.
      await expect(
        asUser(admin, (c) => c.query(`update stepq.team_applications set status = 'accepted'`)),
      ).rejects.toThrow(/permission denied/);

      expect(
        await asUser(admin, (c) => setStatus(c, 'ambassador_applications', ambId, 'approved')),
      ).toBe(true);
      await asUser(admin, (c) => setStatus(c, 'ambassador_applications', ambId, 'contacted'));
      expect(
        await asUser(admin, (c) => setStatus(c, 'ambassador_applications', ambId, 'approved')),
      ).toBe(false);
      const amb = await one('select status, approved_at from stepq.ambassador_applications');
      expect(amb.status).toBe('approved');
      expect(amb.approved_at).toBeInstanceOf(Date);

      await asUser(admin, (c) => setStatus(c, 'backings', backId, 'verified'));
      const res = await backersGET();
      expect(((await res.json()) as { names: string[] }).names).toEqual(['Riya S.']);
      await asUser(admin, (c) => setStatus(c, 'backings', backId, 'rejected'));
      expect(((await (await backersGET()).json()) as { names: string[] }).names).toEqual([]);

      await asUser(admin, (c) => setStatus(c, 'mail', mailId, 'revert_pending'));
      expect(
        (await one('select reply_status from stepq.mail where id = $1', [mailId])).reply_status,
      ).toBe('revert_pending');
      await asUser(admin, (c) => setStatus(c, 'mail', mailId, ''));
      expect(
        (await one('select reply_status from stepq.mail where id = $1', [mailId])).reply_status,
      ).toBeNull();
      await expect(asUser(admin, (c) => setStatus(c, 'backings', backId, ''))).rejects.toThrow(
        'Pick a status.',
      );
    });

    it('deciding statuses email the applicant once per outcome', async () => {
      const { statusMail, queueStatusMail } = await import('./admin/statusMail');
      await ok('submitTeamApplication', team(fixture('resume.pdf')));
      await ok('submitAmbassador', ambassador());
      const { id: appId } = (await query<any>('select id::text from stepq.team_applications'))
        .rows[0]!;
      const { id: ambId } = (await query<any>('select id::text from stepq.ambassador_applications'))
        .rows[0]!;
      const decide = async (table: string, id: string, value: string) => {
        const mail = await asUser(admin, async (c) => {
          await setStatus(c, table, id, value);
          return statusMail(c, table, id, value);
        });
        return mail ? transaction((c) => queueStatusMail(c, mail)) : false;
      };
      expect(await decide('team_applications', appId, 'contacted')).toBe(false);
      expect(await decide('team_applications', appId, 'waiting_confirmation')).toBe(true);
      expect(await decide('team_applications', appId, 'considered')).toBe(false);
      expect(await decide('team_applications', appId, 'waiting_confirmation')).toBe(false);
      expect(await decide('team_applications', appId, 'accepted')).toBe(true);
      const updates = await mails('teamUpdate');
      expect(updates.map((m) => m.props.outcome)).toEqual(['offer', 'accepted']);
      expect(updates[0]).toMatchObject({
        to_addr: 'aarav@gmail.com',
        reply_to: 'connect@stepq.in',
      });

      expect(await decide('ambassador_applications', ambId, 'rejected')).toBe(true);
      expect(await decide('ambassador_applications', ambId, 'approved')).toBe(true);
      expect(await decide('ambassador_applications', ambId, 'approved')).toBe(false);
      expect(await mails('ambassadorNotSelected')).toHaveLength(1);
      expect(await mails('ambassadorApproved')).toHaveLength(1);
    });

    it('records anonymous website visits and clicks, and charts every table', async () => {
      const track = (body: unknown, headers: Record<string, string> = {}) =>
        trackPOST(
          new Request('https://stepq.test/api/track', {
            method: 'POST',
            headers: { 'content-type': 'application/json', host: 'stepq.test', ...headers },
            body: JSON.stringify(body),
          }),
        );
      expect(
        (
          await track({
            kind: 'view',
            path: '/fund?x=1',
            referrer: 'https://www.instagram.com/p/1',
          })
        ).status,
      ).toBe(204);
      await track({ kind: 'view', path: '/', referrer: 'https://stepq.test/fund' });
      await track({ kind: 'click', path: '/', label: '  Join   the waitlist ' });
      await track({ kind: 'view', path: '/admin' });
      await track({ kind: 'hack', path: '/' });
      await track({ kind: 'view', path: 'https://evil.test/' });
      const events = (
        await query('select kind, path, label, referrer from stepq.site_events order by id')
      ).rows;
      expect(events).toEqual([
        { kind: 'view', path: '/fund', label: null, referrer: 'www.instagram.com' },
        { kind: 'view', path: '/', label: null, referrer: null },
        { kind: 'click', path: '/', label: 'Join the waitlist', referrer: null },
      ]);

      await ok('joinWaitlist', join());
      const overview = await asUser(admin, async (c) => readOverview(c, await listTables(c), 7));
      expect(overview.days).toHaveLength(7);
      expect(overview.daily.waitlist!.at(-1)).toBe(1);
      expect(overview.daily.founder_messages).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(overview.daily.rate_limits).toBeUndefined();
      expect(overview.statuses.team_applications).toEqual([]);
      const site = (await asUser(admin, (c) => readSite(c, 7)))!;
      expect(site.views).toHaveLength(7);
      expect(site.views.at(-1)).toBe(2);
      expect(site.clicks.at(-1)).toBe(1);
      expect(site.pages).toEqual([
        { label: '/', count: 1 },
        { label: '/fund', count: 1 },
      ]);
      expect(site.clicked).toEqual([{ label: 'Join the waitlist', count: 1 }]);
      expect(site.referrers).toEqual([{ label: 'www.instagram.com', count: 1 }]);
      expect((await asUser(stranger, (c) => readSite(c, 7)))!.views).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(await asAdmin(stranger, (c) => readSite(c, 7))).toBeNull();
    });

    it('records cookie consent choices for admins only, and rejects malformed ones', async () => {
      const consent = (body: unknown) =>
        consentPOST(
          new Request('https://stepq.test/api/consent', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
          }),
        );
      const id = '3f1c2b9a-7d4e-4c1a-9b2f-0a1b2c3d4e5f';
      const base = { id, version: '2026-12-06', path: '/fund?ref=x' };
      expect((await consent({ ...base, choice: 'declined', source: 'banner' })).status).toBe(204);
      expect((await consent({ ...base, choice: 'accepted', source: 'settings' })).status).toBe(204);
      expect(
        (await consent({ ...base, id: 'nope', choice: 'accepted', source: 'banner' })).status,
      ).toBe(400);
      expect((await consent({ ...base, choice: 'maybe', source: 'banner' })).status).toBe(400);
      expect((await consent({ ...base, choice: 'accepted', source: 'x' })).status).toBe(400);
      expect(
        (
          await query(
            'select consent_id, choice, policy_version, source, path from stepq.cookie_consents order by id',
          )
        ).rows,
      ).toEqual([
        {
          consent_id: id,
          choice: 'declined',
          policy_version: '2026-12-06',
          source: 'banner',
          path: '/fund',
        },
        {
          consent_id: id,
          choice: 'accepted',
          policy_version: '2026-12-06',
          source: 'settings',
          path: '/fund',
        },
      ]);
      expect((await asUser(admin, (c) => readTable(c, 'cookie_consents'))).total).toBe(2);
      expect((await asUser(stranger, (c) => readTable(c, 'cookie_consents'))).total).toBe(0);
    });

    it('skips the admin DDL once applied, and checks admin access once per query', async () => {
      const { rows } = await query<{ qual: string }>(
        `select qual from pg_policies where schemaname = 'stepq' and policyname = 'admins_read'`,
      );
      expect(rows.length).toBeGreaterThan(10);
      expect(rows.every((r) => /SELECT stepq\.is_admin\(\)/i.test(r.qual))).toBe(true);
      const mark = await query<{ d: string }>(
        `select obj_description('stepq.is_admin()'::regprocedure, 'pg_proc') as d`,
      );
      expect(mark.rows[0]!.d).toMatch(/^admin:[0-9a-f]{16}$/);
      const schemaMark = await query<{ d: string }>(
        `select obj_description('stepq'::regnamespace, 'pg_namespace') as d`,
      );
      expect(schemaMark.rows[0]!.d).toMatch(/^schema:[0-9a-f]{16}$/);
    });

    describe('managing admins', () => {
      // The parts of Supabase's auth schema that stepq.add_admin writes to.
      beforeAll(async () => {
        await query(`
          create schema if not exists extensions;
          create extension if not exists pgcrypto schema extensions;
          create schema if not exists auth;
          create table if not exists auth.users (
            instance_id uuid, id uuid primary key, aud text, role text, email text,
            encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb,
            raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
            confirmation_token text, recovery_token text, email_change_token_new text,
            email_change text
          );
          create table if not exists auth.identities (
            id uuid primary key, user_id uuid, provider_id text, provider text,
            identity_data jsonb, last_sign_in_at timestamptz, created_at timestamptz,
            updated_at timestamptz
          );`);
      });
      beforeEach(() => query('truncate auth.users, auth.identities'));

      it('an admin creates a confirmed account for a new email, with a hashed password', async () => {
        expect(await asUser(admin, (c) => addAdmin(c, ' New.Admin@StepQ.in ', 'walk-more-8'))).toBe(
          'created',
        );
        const { rows } = await query<{ id: string; ok: boolean; confirmed: boolean }>(
          `select id, encrypted_password = extensions.crypt('walk-more-8', encrypted_password) as ok,
             email_confirmed_at is not null as confirmed
           from auth.users where email = 'new.admin@stepq.in'`,
        );
        expect(rows[0]).toMatchObject({ ok: true, confirmed: true });
        const ids = await query('select 1 from auth.identities where user_id = $1', [rows[0]!.id]);
        expect(ids.rows).toHaveLength(1);
        const added = await query('select added_by from stepq.admins where user_id = $1', [
          rows[0]!.id,
        ]);
        expect(added.rows[0]).toEqual({ added_by: admin.email });
        expect(await isAdmin({ id: rows[0]!.id, email: 'new.admin@stepq.in' })).toBe(true);
      });

      it('an existing account is promoted and keeps its password', async () => {
        await query(
          `insert into auth.users (id, email, encrypted_password) values ($1, $2, 'old-hash')`,
          [stranger.id, stranger.email],
        );
        expect(await asUser(admin, (c) => addAdmin(c, stranger.email, ''))).toBe('promoted');
        expect(await isAdmin(stranger)).toBe(true);
        const { rows } = await query('select encrypted_password from auth.users where id = $1', [
          stranger.id,
        ]);
        expect(rows[0]).toEqual({ encrypted_password: 'old-hash' });
        expect((await query('select 1 from auth.users')).rows).toHaveLength(1);
      });

      it('checks the email and password', async () => {
        await expect(
          asUser(admin, (c) => addAdmin(c, 'not-an-email', 'walk-more-8')),
        ).rejects.toThrow('Enter a valid email.');
        await expect(asUser(admin, (c) => addAdmin(c, 'a@b.in', 'short'))).rejects.toThrow(
          /at least 8 characters/,
        );
      });

      it('non-admins cannot add or remove admins', async () => {
        await expect(
          asUser(stranger, (c) => addAdmin(c, stranger.email, 'walk-more-8')),
        ).rejects.toThrow('Only admins can add admins.');
        await expect(asUser(stranger, (c) => removeAdmin(c, admin.id))).rejects.toThrow(
          'Only admins can remove admins.',
        );
        expect(await isAdmin(stranger)).toBe(false);
        expect(await isAdmin(admin)).toBe(true);
      });

      it('an admin removes another admin, but not themselves', async () => {
        await query('insert into stepq.admins (user_id, email) values ($1, $2)', [
          stranger.id,
          stranger.email,
        ]);
        await expect(asUser(admin, (c) => removeAdmin(c, admin.id))).rejects.toThrow(
          'You cannot remove yourself.',
        );
        await asUser(admin, (c) => removeAdmin(c, stranger.id));
        expect(await isAdmin(stranger)).toBe(false);
        expect(await isAdmin(admin)).toBe(true);
      });

      const newAdmin = async (email: string) => {
        await asUser(admin, (c) => addAdmin(c, email, 'walk-more-8'));
        const { rows } = await query<{ id: string }>('select id from auth.users where email = $1', [
          email,
        ]);
        return rows[0]!.id;
      };
      const passwordIs = async (id: string, pw: string) =>
        (
          await query<{ ok: boolean }>(
            'select encrypted_password = extensions.crypt($2, encrypted_password) as ok from auth.users where id = $1',
            [id, pw],
          )
        ).rows[0]!.ok;

      it('an admin edits a name, email and password; empty fields stay as they are', async () => {
        const id = await newAdmin('priya@stepq.in');
        const changed = randomUUID();
        await asUser(admin, (c) =>
          updateAdmin(c, id, {
            name: 'Priya',
            email: ' Priya.S@StepQ.in ',
            password: changed,
          }),
        );
        expect(await asUser(admin, (c) => readAdmin(c, id))).toEqual({
          userId: id,
          email: 'priya.s@stepq.in',
          name: 'Priya',
        });
        const { rows } = await query<{ email: string; meta: { full_name: string }; ident: string }>(
          `select u.email, u.raw_user_meta_data as meta, i.identity_data ->> 'email' as ident
           from auth.users u join auth.identities i on i.user_id = u.id where u.id = $1`,
          [id],
        );
        expect(rows[0]).toEqual({
          email: 'priya.s@stepq.in',
          meta: { full_name: 'Priya' },
          ident: 'priya.s@stepq.in',
        });
        expect(await passwordIs(id, changed)).toBe(true);

        await asUser(admin, (c) =>
          updateAdmin(c, id, { name: 'Priya S', email: '', password: '' }),
        );
        expect(await passwordIs(id, changed)).toBe(true);
        expect((await asUser(admin, (c) => readAdmin(c, id)))!.email).toBe('priya.s@stepq.in');
      });

      it('rejects a short password, a bad or taken email, and non-admins', async () => {
        const id = await newAdmin('priya@stepq.in');
        await newAdmin('kabir@stepq.in');
        await expect(
          asUser(admin, (c) => updateAdmin(c, id, { password: 'short' })),
        ).rejects.toThrow('at least 8 characters');
        await expect(asUser(admin, (c) => updateAdmin(c, id, { email: 'nope' }))).rejects.toThrow(
          'Enter a valid email.',
        );
        await expect(
          asUser(admin, (c) => updateAdmin(c, id, { email: 'KABIR@stepq.in' })),
        ).rejects.toThrow('Another account already uses that email.');
        await expect(
          asUser(stranger, (c) => updateAdmin(c, id, { password: 'hijacked-1' })),
        ).rejects.toThrow('Only admins can edit admins.');
        expect(await passwordIs(id, 'walk-more-8')).toBe(true);
      });

      it('an admin deletes another admin and their account, but not themselves', async () => {
        const id = await newAdmin('priya@stepq.in');
        await expect(asUser(admin, (c) => deleteAdmin(c, admin.id))).rejects.toThrow(
          'You cannot delete yourself.',
        );
        await expect(asUser(stranger, (c) => deleteAdmin(c, id))).rejects.toThrow(
          'Only admins can delete admins.',
        );
        await asUser(admin, (c) => deleteAdmin(c, id));
        expect(await isAdmin({ id, email: 'priya@stepq.in' })).toBe(false);
        expect((await query('select 1 from auth.users where id = $1', [id])).rows).toHaveLength(0);
        expect(
          (await query('select 1 from auth.identities where user_id = $1', [id])).rows,
        ).toHaveLength(0);
        expect(await isAdmin(admin)).toBe(true);
      });
    });
  });
  describe('parental consent', () => {
    const teen = '00000000-0000-0000-0000-0000000000a1';
    const adult = '00000000-0000-0000-0000-0000000000a2';
    const realFetch = globalThis.fetch;
    beforeAll(async () => {
      process.env.SUPABASE_URL = 'https://auth.stepq.test';
      process.env.SUPABASE_ANON_KEY = 'anon';
      // The few columns the handlers use, as in stepq-app's migrations.
      await query(`
        create schema if not exists app;
        create table if not exists app.profiles (id uuid primary key, display_name text not null, birthdate date);
        create table if not exists app.parental_consents (
          child_id uuid primary key references app.profiles (id) on delete cascade,
          parent_name text not null, parent_email text not null, token_hash text not null unique,
          status text not null default 'pending', request_count integer not null default 1,
          requested_at timestamptz not null default now(), responded_at timestamptz,
          responder_name text, relationship text, responder_birth_year integer,
          responder_ip_hash text, notice_version text);
        create table if not exists app.consents (
          id bigint generated always as identity primary key, user_id uuid not null,
          purpose text not null, version text not null, granted_at timestamptz not null default now(),
          withdrawn_at timestamptz);`);
      // Supabase Auth's /user: the token is the user id.
      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const href = String(input);
        if (!href.startsWith('https://auth.stepq.test/auth/v1/user')) return realFetch(input, init);
        const token = new Headers(init?.headers).get('authorization')?.replace('Bearer ', '');
        if (!token?.startsWith('00000000')) return new Response('{}', { status: 401 });
        return Response.json({ id: token, email: 'teen@stepq.test' });
      }) as typeof fetch;
    });
    afterAll(() => {
      globalThis.fetch = realFetch;
    });
    beforeEach(async () => {
      await query('truncate app.parental_consents, app.consents, app.profiles cascade');
      await query(
        `insert into app.profiles values ($1, 'Aarav Mehta', current_date - interval '15 years'),
           ($2, 'Riya Sharma', '2001-03-14')`,
        [teen, adult],
      );
    });
    const ask = (token: string, extra: object = {}) =>
      api('requestParentConsent', {
        accessToken: token.padEnd(36, '0').slice(0, 36),
        parentName: 'Sunita Mehta',
        parentEmail: 'sunita@gmail.com',
        ...extra,
      });
    const linkToken = async () => {
      const { rows } = await query<{ props: { consentUrl: string } }>(
        `select props from stepq.mail where template = 'parentConsent' order by id desc limit 1`,
      );
      return new URL(rows[0]!.props.consentUrl).searchParams.get('token')!;
    };
    const answer = (token: string, decision: 'grant' | 'decline', extra: object = {}) =>
      api('respondParentConsent', {
        token,
        decision,
        parentName: 'Sunita Mehta',
        relationship: 'parent',
        birthYear: 1985,
        ...extra,
      });

    it('emails the parent a one-time link and stores only its hash', async () => {
      expect(
        await ok('requestParentConsent', {
          accessToken: teen,
          parentName: 'Sunita Mehta',
          parentEmail: 'Sunita@Gmail.com',
        }),
      ).toEqual({ sentTo: 'sunita@gmail.com' });
      const token = await linkToken();
      const { rows } = await query<{ token_hash: string; status: string }>(
        'select token_hash, status from app.parental_consents where child_id = $1',
        [teen],
      );
      expect(rows[0]!.status).toBe('pending');
      expect(rows[0]!.token_hash).not.toContain(token);
      expect(await ok('describeParentConsent', { token })).toEqual({
        childName: 'Aarav',
        status: 'pending',
      });
    });

    it("refuses a bad session, adults, and the teen's own email", async () => {
      expect((await ask('not-a-user-token-at-all-xxxxxxxx')).body.error.code).toBe(
        'permission-denied',
      );
      expect((await ask(adult)).body.error.code).toBe('failed-precondition');
      expect((await ask(teen, { parentEmail: 'teen@stepq.test' })).body.error.code).toBe(
        'invalid-argument',
      );
    });

    it('a parent grants consent once, and it is logged for the teen', async () => {
      await ask(teen);
      const token = await linkToken();
      expect(
        (await answer(token, 'grant', { birthYear: new Date().getFullYear() - 16 })).body.error
          .details.fields.birthYear,
      ).toMatch(/adult/);
      expect(
        await ok('respondParentConsent', {
          token,
          decision: 'grant',
          parentName: 'Sunita Mehta',
          relationship: 'parent',
          birthYear: 1985,
        }),
      ).toEqual({ status: 'granted' });
      expect((await answer(token, 'grant')).body.result).toEqual({ status: 'granted' });
      expect((await answer(token, 'decline')).body.error.code).toBe('failed-precondition');
      const { rows } = await query<{ purpose: string }>(
        'select purpose from app.consents where user_id = $1',
        [teen],
      );
      expect(rows.map((r) => r.purpose)).toEqual(['parental']);
      // The parent gets one copy of their consent, however often they press the button.
      const mail = await query<{ to_addr: string; props: { childName: string } }>(
        `select to_addr, props from stepq.mail where template = 'parentConsentGranted'`,
      );
      expect(mail.rows).toHaveLength(1);
      expect(mail.rows[0]!.props.childName).toBe('Aarav');
    });

    it("admins read parents' answers on the dashboard, without the link's hash", async () => {
      await ask(teen);
      await answer(await linkToken(), 'grant');
      // The view is made once the app's table exists (next server start).
      await query((await import('./admin/schema')).ADMIN_SQL);
      const admin = { id: randomUUID(), email: 'consent-admin@stepq.in' };
      const stranger = { id: randomUUID(), email: 'someone@gmail.com' };
      await query('insert into stepq.admins (user_id, email) values ($1, $2)', [
        admin.id,
        admin.email,
      ]);
      try {
        const tables = await asUser(admin, listTables);
        expect(tables.find((t) => t.name === 'parental_consents')).toMatchObject({
          label: 'Parental consent',
          count: 1,
        });
        const page = await asUser(admin, (c) => readTable(c, 'parental_consents'));
        const names = page.columns.map((col) => col.name);
        expect(names).not.toContain('token_hash');
        expect(names).not.toContain('responder_ip_hash');
        expect(page.ids).toEqual([teen]);
        expect(page.rows[0]![names.indexOf('status')]).toBe('granted');
        expect(page.rows[0]![names.indexOf('responder_name')]).toBe('Sunita Mehta');
        // Not through the view's back door either.
        await expect(
          asUser(admin, (c) => c.query('select token_hash from app.parental_consents')),
        ).rejects.toThrow(/permission denied/);
        // A signed-in non-admin sees no rows.
        expect(await asUser(stranger, (c) => countRows(c, 'parental_consents'))).toBe(0);
      } finally {
        await query('delete from stepq.admins where user_id = $1', [admin.id]);
      }
    });

    it('a parent can decline, and unknown links are not found', async () => {
      await ask(teen);
      expect((await answer(await linkToken(), 'decline')).body.result).toEqual({
        status: 'declined',
      });
      expect((await api('describeParentConsent', { token: 'x'.repeat(43) })).body.error.code).toBe(
        'not-found',
      );
    });

    it('a link stops working after 7 days', async () => {
      await ask(teen);
      const token = await linkToken();
      await query(
        `update app.parental_consents set requested_at = now() - interval '8 days' where child_id = $1`,
        [teen],
      );
      expect((await api('describeParentConsent', { token })).body.error.code).toBe('not-found');
      expect((await answer(token, 'grant')).body.error.code).toBe('not-found');
    });
  });
  describe('member emails (lifecycle)', () => {
    const old = '00000000-0000-0000-0000-0000000000e1';
    const fresh = '00000000-0000-0000-0000-0000000000e2';
    const teen = '00000000-0000-0000-0000-0000000000e3';
    const quiet = '00000000-0000-0000-0000-0000000000e4';
    /** The most recent Monday, 8:30 am India time (03:00 UTC), as the job's clock. */
    const monday = () => {
      const d = new Date();
      d.setUTCHours(3, 0, 0, 0);
      while (d.getUTCDay() !== 1 || d > new Date()) d.setUTCDate(d.getUTCDate() - 1);
      return d;
    };
    const mails = async (template: string) =>
      (
        await query<{ to_addr: string; props: any; headers: Record<string, string> | null }>(
          'select to_addr, props, headers from stepq.mail where template = $1 order by id',
          [template],
        )
      ).rows;
    const addUser = async (id: string, email: string, extra = '') => {
      await query(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [
        id,
        email,
      ]);
      await query(
        `insert into app.profiles (id, display_name, username, birthdate, created_at${extra ? ', ' + extra.split('=')[0] : ''})
         values ($1, $2, $3, $4, ${extra ? "now() - interval '30 days', " + extra.split('=')[1] : "now() - interval '30 days'"})`,
        [id, `${email.split('@')[0]} Test`, email.split('@')[0], '1995-01-01'],
      );
    };

    beforeAll(async () => {
      // The columns the email job reads, as in stepq-app's migrations.
      await query(`
        create schema if not exists auth;
        create table if not exists auth.users (
          instance_id uuid, id uuid primary key, aud text, role text, email text,
          encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb,
          raw_user_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
          confirmation_token text, recovery_token text, email_change_token_new text,
          email_change text);
        create schema if not exists app;
        create table if not exists app.profiles (id uuid primary key, display_name text not null, birthdate date);
        alter table app.profiles add column if not exists username text,
          add column if not exists daily_goal integer not null default 8000,
          add column if not exists plan text not null default 'free',
          add column if not exists created_at timestamptz not null default now(),
          add column if not exists qrun_host boolean not null default false,
          add column if not exists pro_since timestamptz,
          add column if not exists pro_source text;
        create table if not exists app.parental_consents (
          child_id uuid primary key references app.profiles (id) on delete cascade,
          parent_name text not null, parent_email text not null, token_hash text not null unique,
          status text not null default 'pending', request_count integer not null default 1,
          requested_at timestamptz not null default now(), responded_at timestamptz,
          responder_name text, relationship text, responder_birth_year integer,
          responder_ip_hash text, notice_version text);
        create table if not exists app.daily_steps (user_id uuid not null, day date not null,
          steps integer not null default 0, primary key (user_id, day));
        create table if not exists app.friendships (requester uuid not null, addressee uuid not null,
          status text not null default 'pending', created_at timestamptz not null default now(),
          primary key (requester, addressee));
        create table if not exists app.push_tokens (token text primary key, user_id uuid not null,
          platform text not null default 'android', updated_at timestamptz not null default now());
        create table if not exists app.deleted_accounts (user_id uuid primary key, email text,
          display_name text, username text, signed_up_at timestamptz,
          deleted_at timestamptz not null default now());
        create table if not exists app.challenges (id uuid primary key default gen_random_uuid(),
          title text not null, starts_at timestamptz not null, ends_at timestamptz not null);
        create table if not exists app.challenge_entries (challenge_id uuid not null,
          user_id uuid not null, primary key (challenge_id, user_id));
        create table if not exists app.store_subscriptions (
          original_transaction_id text primary key, user_id uuid not null, product_id text not null,
          environment text not null, expires_at timestamptz, revoked_at timestamptz,
          auto_renew boolean, updated_at timestamptz not null default now(),
          created_at timestamptz not null default now());`);
    });
    beforeEach(async () => {
      process.env.LIFECYCLE_EMAILS = 'on';
      await query(`truncate auth.users, app.profiles, app.daily_steps, app.friendships,
        app.push_tokens, app.deleted_accounts, app.challenges, app.challenge_entries,
        app.store_subscriptions, stepq.mail cascade`);
      // The email tables come from the admin SQL, applied on the job's first run.
      await query(`do $$ begin
        if to_regclass('stepq.email_sends') is not null then
          truncate stepq.email_sends, stepq.email_state, stepq.email_meta, stepq.email_prefs;
        end if; end $$`);
    });
    afterAll(async () => {
      delete process.env.LIFECYCLE_EMAILS;
      // Leave the database as other tests expect it on the next run.
      await query(`drop table if exists app.daily_steps, app.friendships, app.push_tokens,
        app.deleted_accounts, app.challenges, app.challenge_entries, app.store_subscriptions
        cascade`);
    });

    it('does nothing unless LIFECYCLE_EMAILS=on', async () => {
      delete process.env.LIFECYCLE_EMAILS;
      expect(await runLifecycleEmails()).toEqual({ enabled: false });
    });

    it('welcomes only people who sign up after it was switched on, once', async () => {
      await addUser(old, 'old@stepq.test');
      await query(`update app.profiles set created_at = now() - interval '1 hour'`);
      const first = await runLifecycleEmails();
      expect(first).toMatchObject({ enabled: true, errors: [] });
      expect(await mails('welcome')).toHaveLength(0);

      await query(
        `insert into auth.users (id, email, email_confirmed_at) values ($1, 'fresh@stepq.test', now())`,
        [fresh],
      );
      await query(
        `insert into app.profiles (id, display_name, username, birthdate, daily_goal)
         values ($1, 'Riya Sharma', 'riya', '1999-02-02', 10000)`,
        [fresh],
      );
      await runLifecycleEmails();
      await runLifecycleEmails();
      const sent = await mails('welcome');
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({
        to_addr: 'fresh@stepq.test',
        props: { firstName: 'Riya', dailyGoal: 10000 },
        headers: null,
      });
    });

    it('welcomes Google sign-ups too, but not unconfirmed email sign-ups', async () => {
      await runLifecycleEmails(); // first run: sets the start time
      const google = '00000000-0000-4000-8000-0000000000a1';
      const unconfirmed = '00000000-0000-4000-8000-0000000000a2';
      await query(
        `insert into auth.users (id, email, email_confirmed_at, raw_app_meta_data) values
           ($1, 'google@stepq.test', null, '{"provider": "google", "providers": ["google"]}'),
           ($2, 'pending@stepq.test', null, '{"provider": "email", "providers": ["email"]}')`,
        [google, unconfirmed],
      );
      await query(
        `insert into app.profiles (id, display_name, username, birthdate) values
           ($1, 'Asha Rao', 'asha', '1998-03-03'), ($2, 'Dev Mehta', 'dev', '1997-04-04')`,
        [google, unconfirmed],
      );
      await runLifecycleEmails();
      expect((await mails('welcome')).map((m) => m.to_addr)).toEqual(['google@stepq.test']);
    });

    it('sends Welcome to Pro, QRun host approved and Pro ended on plan changes', async () => {
      await addUser(old, 'old@stepq.test');
      await runLifecycleEmails(); // baseline: nothing changed yet
      await query(
        `update app.profiles set plan = 'pro', pro_source = 'admin', pro_since = now() where id = $1`,
        [old],
      );
      await runLifecycleEmails();
      await runLifecycleEmails();
      expect(await mails('welcomePro')).toEqual([
        expect.objectContaining({
          props: expect.objectContaining({ source: 'admin', firstName: 'Old' }),
        }),
      ]);
      await query(`update app.profiles set qrun_host = true where id = $1`, [old]);
      await runLifecycleEmails();
      expect(await mails('qrunHostApproved')).toHaveLength(1);
      await query(`update app.profiles set plan = 'free' where id = $1`, [old]);
      await runLifecycleEmails();
      expect(await mails('proEnded')).toHaveLength(1);
    });

    it('emails a deleted account once', async () => {
      await runLifecycleEmails();
      await query(
        `insert into app.deleted_accounts (user_id, email, display_name) values ($1, 'gone@stepq.test', 'Kabir Mehta')`,
        [old],
      );
      await runLifecycleEmails();
      await runLifecycleEmails();
      expect(await mails('accountDeleted')).toEqual([
        expect.objectContaining({ to_addr: 'gone@stepq.test' }),
      ]);
    });

    it('sends the Monday summary to adults who walked, with one-click unsubscribe', async () => {
      const now = monday();
      const lastWeek = new Date(now.getTime() - 7 * 86_400_000).toISOString().slice(0, 10);
      await addUser(old, 'old@stepq.test');
      await addUser(teen, 'teen@stepq.test');
      await query(
        `update app.profiles set birthdate = current_date - interval '15 years' where id = $1`,
        [teen],
      );
      await addUser(quiet, 'quiet@stepq.test');
      for (const id of [old, teen, quiet]) {
        await query(
          `insert into app.daily_steps (user_id, day, steps)
           select $1, $2::date + i, 9000 + i * 100 from generate_series(0, 6) i`,
          [id, lastWeek],
        );
      }
      await runLifecycleEmails(now);
      // The quiet one unsubscribes from everything, then a new week starts.
      const { unsubscribeAll } = await import('./email/prefs');
      await unsubscribeAll(quiet);
      await query('truncate stepq.email_sends, stepq.mail');
      await runLifecycleEmails(now);
      const sent = await mails('weeklySummary');
      expect(sent.map((m) => m.to_addr)).toEqual(['old@stepq.test']);
      expect(sent[0]!.props).toMatchObject({
        totalSteps: 65100,
        goalDays: 7,
        streakDays: 7,
        bestDayLabel: 'Sunday',
        isPro: false,
      });
      expect(sent[0]!.props.unsubscribeUrl).toMatch(
        /^https:\/\/stepq\.test\/email\/preferences\?t=/,
      );
      expect(sent[0]!.headers).toMatchObject({
        'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      });
      expect(sent[0]!.headers!['List-Unsubscribe']).toMatch(/\/api\/email\/unsubscribe\?t=/);
    });

    it('every job runs cleanly in each of its windows', async () => {
      await addUser(old, 'old@stepq.test');
      const base = monday().getTime();
      // 8:30, 9:30, 10:30, 19:00 and 23:30 India time on a Monday.
      for (const h of [0, 1, 2, 10.5, 15]) {
        const r = await runLifecycleEmails(new Date(base + h * 3_600_000));
        expect(r).toMatchObject({ enabled: true, errors: [] });
      }
    });

    it('celebrates a 30-day streak the next morning, once', async () => {
      // A Tuesday, so the Monday summary doesn't take the day's one email.
      const now = new Date(monday().getTime() + 86_400_000);
      const today = now.toISOString().slice(0, 10);
      await addUser(old, 'old@stepq.test');
      await query(
        `insert into app.daily_steps (user_id, day, steps)
         select $1, $2::date - i, 8500 from generate_series(1, 30) i`,
        [old, today],
      );
      await runLifecycleEmails(now);
      await runLifecycleEmails(now);
      expect((await mails('milestone')).map((m) => m.props)).toEqual([
        expect.objectContaining({ kind: 'streak', value: 30 }),
      ]);
    });

    it('caps lifecycle email at one a day', async () => {
      const now = monday();
      const today = now.toISOString().slice(0, 10);
      await addUser(old, 'old@stepq.test');
      // Walked all of last week (weekly summary) and 30 days in a row (milestone).
      await query(
        `insert into app.daily_steps (user_id, day, steps)
         select $1, $2::date - i, 8500 from generate_series(1, 30) i`,
        [old, today],
      );
      await runLifecycleEmails(now);
      expect(await mails('weeklySummary')).toHaveLength(1);
      expect(await mails('milestone')).toHaveLength(0);
    });

    it('test sends: one of every member email to each address, nothing else', async () => {
      const { parseTestRecipients, queueTestEmails } = await import('./email/testSend');
      expect(() => parseTestRecipients('not-an-email')).toThrow();
      expect(() => parseTestRecipients('a@x.in,b@x.in,c@x.in,d@x.in,e@x.in,f@x.in')).toThrow();
      const to = parseTestRecipients(' A@stepq.test, b@stepq.test ,a@stepq.test');
      expect(to).toEqual(['a@stepq.test', 'b@stepq.test']);
      expect(await queueTestEmails(to)).toBe(40);
      const { rows } = await query<{ subject: string }>(
        `select subject from stepq.mail where to_addr = 'a@stepq.test' order by id`,
      );
      expect(rows).toHaveLength(20);
      expect(rows.every((r) => r.subject.startsWith('[Test] '))).toBe(true);
      expect((await query('select 1 from stepq.email_sends')).rows).toHaveLength(0);
    });

    it('one-click unsubscribe works by POST only, with a signed link', async () => {
      const { emailToken, getPrefs } = await import('./email/prefs');
      const { POST, GET } = await import('../app/api/email/unsubscribe/route');
      const t = encodeURIComponent(emailToken(old));
      const get = GET(new Request(`https://stepq.test/api/email/unsubscribe?t=${t}`));
      expect(get.status).toBe(303);
      expect((await getPrefs(old)).unsubscribedAll).toBe(false);
      const bad = await POST(
        new Request('https://stepq.test/api/email/unsubscribe?t=forged', { method: 'POST' }),
      );
      expect(bad.status).toBe(400);
      const res = await POST(
        new Request(`https://stepq.test/api/email/unsubscribe?t=${t}`, { method: 'POST' }),
      );
      expect(res.status).toBe(200);
      expect((await getPrefs(old)).unsubscribedAll).toBe(true);
    });
  });
});
