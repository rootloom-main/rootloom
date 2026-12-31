const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const root = path.join(__dirname, '../..');
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request.startsWith('@/')) return resolve.call(this, path.join(root, `${request.slice(2)}.ts`), ...rest);
  return resolve.call(this, request, ...rest);
};
const load = Module._load;
Module._load = function (request, ...rest) {
  return request === 'server-only' ? {} : load.call(this, request, ...rest);
};
require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const { hashForMeta, normalizePhoneForMeta, sendMetaPurchase } = require(path.join(root, 'lib/analytics/meta-capi.ts'));
const sha = (value) => createHash('sha256').update(value).digest('hex');

const order = {
  id: 'o1', user_id: 'u1', order_number: 'ORD1', status: 'processing', payment_status: 'completed', payment_id: 'pay_1',
  total: '1049.50', shipping_cost: '50', coupon_code: null,
  shipping_address: { phone: '+91 98765 43210', city: 'New Delhi', postal_code: '110 001' },
  order_items: [{ product_id: 'p1', quantity: 2, price: '499.75' }],
};

function database(orderRow, checkoutContext) {
  return {
    auth: { admin: { getUserById: async () => ({ data: { user: { email: ' Buyer@Example.com ' } } }) } },
    from(table) {
      const query = {
        select: () => query, eq: () => query, order: () => query,
        single: async () => ({ data: orderRow }),
        limit: async () => ({ data: table === 'payments' ? [{ metadata: { meta_browser_context: checkoutContext } }] : [] }),
      };
      return query;
    },
  };
}

const realFetch = global.fetch;
let sent;
test.beforeEach(() => {
  sent = [];
  process.env.META_CAPI_ACCESS_TOKEN = 'token';
  global.fetch = async (url, init) => { sent.push([url, JSON.parse(init.body)]); return { ok: true }; };
});
test.afterEach(() => { global.fetch = realFetch; delete process.env.META_CAPI_ACCESS_TOKEN; });

test('personal details are normalised and hashed', () => {
  assert.equal(hashForMeta(' Buyer@Example.com '), sha('buyer@example.com'));
  assert.equal(hashForMeta('  '), undefined);
  for (const phone of ['9876543210', '09876543210', '+91 98765 43210']) {
    assert.equal(normalizePhoneForMeta(phone), '919876543210');
  }
});

test('purchase uses the order number as event id and sends no readable personal data', async () => {
  assert.equal(await sendMetaPurchase(database(order), 'o1', { fbp: 'fbp1', fbc: 'fbc1', ip: '1.2.3.4', userAgent: 'UA' }), true);
  const [url, body] = sent[0];
  const event = body.data[0];
  assert.match(url, /\/29790787317251638\/events$/);
  assert.equal(event.event_id, 'ORD1');
  assert.equal(event.custom_data.value, 1049.5);
  assert.deepEqual(event.user_data, {
    fbp: 'fbp1', fbc: 'fbc1', client_ip_address: '1.2.3.4', client_user_agent: 'UA',
    em: sha('buyer@example.com'), ph: sha('919876543210'), ct: sha('newdelhi'), zp: sha('110001'),
    country: sha('in'), external_id: sha('u1'),
  });
  assert.doesNotMatch(JSON.stringify(body), /example\.com|98765|delhi/i);
});

test('webhook purchases use the browser details saved at checkout', async () => {
  await sendMetaPurchase(database(order, { fbp: 'saved', userAgent: 'Saved UA' }), 'o1');
  assert.equal(sent[0][1].data[0].user_data.fbp, 'saved');
  assert.equal(sent[0][1].data[0].user_data.client_user_agent, 'Saved UA');
});

test('unpaid orders and a missing token send nothing, and Meta being down never throws', async () => {
  assert.equal(await sendMetaPurchase(database({ ...order, payment_status: 'pending' }), 'o1', {}), false);
  delete process.env.META_CAPI_ACCESS_TOKEN;
  assert.equal(await sendMetaPurchase(database(order), 'o1', {}), false);
  assert.equal(sent.length, 0);
  process.env.META_CAPI_ACCESS_TOKEN = 'token';
  global.fetch = async () => { throw new Error('down'); };
  assert.equal(await sendMetaPurchase(database(order), 'o1', {}), false);
});

test('each purchase logs whether it was accepted or why it was skipped, without personal details', async (t) => {
  const lines = [];
  for (const level of ['info', 'warn']) t.mock.method(console, level, (...args) => lines.push(args.join(' ')));
  await sendMetaPurchase(database(order), 'o1', {});
  await sendMetaPurchase(database({ ...order, payment_status: 'failed' }), 'o1', {});
  assert.deepEqual(lines, [
    '[Meta CAPI] Purchase accepted ORD1',
    '[Meta CAPI] Purchase skipped ORD1 status=processing payment_status=failed',
  ]);
});
