// A stand-in for Razorpay's API for e2e runs (started by playwright.config.ts): the site's
// server creates orders and reads payments here (RAZORPAY_API_URL), and the fake Checkout in
// razorpay.ts "pays" an order through /test/pay, which signs the result with the key secret.
// Usage: node razorpayMock.mjs <port>
import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';

const KEY = 'rzp_test_E2E';
const SECRET = 'e2e-razorpay-secret';
const port = Number(process.argv[2] ?? 3101);
const orders = new Map();
const payments = new Map();
let seq = 0;

const send = (res, status, body) => {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(JSON.stringify(body));
};

createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, {});
  let raw = '';
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  const path = new URL(req.url, 'http://x').pathname;

  if (path === '/health') return send(res, 200, { ok: true });
  if (path === '/test/reset') {
    orders.clear();
    payments.clear();
    return send(res, 200, { ok: true });
  }
  if (path === '/test/orders') return send(res, 200, [...orders.values()]);
  if (path === '/test/pay') {
    const order = orders.get(body.order_id);
    if (!order) return send(res, 400, { error: { description: 'No such order' } });
    const id = `pay_E2E${++seq}`;
    payments.set(id, {
      id,
      amount: order.amount,
      currency: 'INR',
      status: 'captured',
      order_id: order.id,
    });
    order.status = 'paid';
    const signature = createHmac('sha256', SECRET).update(`${order.id}|${id}`).digest('hex');
    return send(res, 200, {
      razorpay_payment_id: id,
      razorpay_order_id: order.id,
      razorpay_signature: signature,
    });
  }

  const auth = req.headers.authorization ?? '';
  if (auth !== `Basic ${Buffer.from(`${KEY}:${SECRET}`).toString('base64')}`) {
    return send(res, 401, { error: { description: 'Authentication failed' } });
  }
  if (req.method === 'POST' && path === '/v1/orders') {
    const order = { id: `order_E2E${++seq}`, status: 'created', ...body };
    orders.set(order.id, order);
    return send(res, 200, order);
  }
  const m = /^\/v1\/payments\/([^/]+)(\/capture)?$/.exec(path);
  const p = m && payments.get(m[1]);
  if (!p) return send(res, 400, { error: { description: 'Not found' } });
  if (m[2]) p.status = 'captured';
  return send(res, 200, p);
}).listen(port, '127.0.0.1');
