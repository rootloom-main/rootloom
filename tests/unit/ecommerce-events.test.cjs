const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const { trackFunnelEvent } = require(path.join(__dirname, '../../lib/analytics/ecommerce.ts'));
const items = [{ id: 'p1', name: 'Kurta', quantity: 2, price: 499.75 }, { id: 'p2', name: 'Shirt', quantity: 1, price: 100 }];

const realFetch = global.fetch;
let requests;
test.beforeEach(() => {
  requests = [];
  global.document = { cookie: '_fbp=fb.1.1.1' };
  global.fetch = async (url, init) => { requests.push([url, JSON.parse(init.body)]); };
});
test.afterEach(() => { delete global.window; delete global.document; global.fetch = realFetch; });

test('each funnel step reaches GA4 and Meta with matching totals and ids', () => {
  for (const [meta, ga4] of [['ViewContent', 'view_item'], ['AddToCart', 'add_to_cart'], ['InitiateCheckout', 'begin_checkout']]) {
    const calls = [];
    requests.length = 0;
    global.window = { location: { pathname: '/product/kurta' }, fbq: (...args) => calls.push(args) };
    trackFunnelEvent(meta, items);

    assert.equal(window.dataLayer.length, 1);
    assert.equal(Object.prototype.toString.call(window.dataLayer[0]), '[object Arguments]');
    assert.deepEqual(Array.from(window.dataLayer[0]), ['event', ga4, {
      send_to: 'G-WM7TSW3FQP', currency: 'INR', value: 1099.5,
      items: [
        { item_id: 'p1', item_name: 'Kurta', price: 499.75, quantity: 2 },
        { item_id: 'p2', item_name: 'Shirt', price: 100, quantity: 1 },
      ],
    }]);
    assert.deepEqual(calls, [['track', meta, {
      value: 1099.5, currency: 'INR', content_ids: ['p1', 'p2'],
      contents: [{ id: 'p1', quantity: 2, item_price: 499.75 }, { id: 'p2', quantity: 1, item_price: 100 }],
      num_items: 3,
    }, { eventID: calls[0][3].eventID }]]);
    assert.match(calls[0][3].eventID, /^[\w-]{8,64}$/);
    assert.deepEqual(requests, [['/api/meta-events', {
      event: meta, eventId: calls[0][3].eventID, items, path: '/product/kurta',
    }]]);
  }
});

test('without the _fbp cookie the server copy waits, but leaving the page sends it once', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  global.document = { cookie: '' };
  let leavePage;
  global.window = { location: { pathname: '/' }, addEventListener: (name, listener) => { if (name === 'pagehide') leavePage = listener; } };
  trackFunnelEvent('AddToCart', items);
  assert.equal(requests.length, 0);
  leavePage();
  assert.equal(requests.length, 1);
  t.mock.timers.tick(1500);
  assert.equal(requests.length, 1);
});

test('a blocked Pixel does not stop GA4 or the server copy, and empty or server-side calls send nothing', () => {
  trackFunnelEvent('AddToCart', items);
  global.window = { location: { pathname: '/' } };
  trackFunnelEvent('AddToCart', items);
  assert.equal(window.dataLayer.length, 1);
  assert.equal(requests.length, 1);
  trackFunnelEvent('AddToCart', []);
  assert.equal(requests.length, 1);
  assert.equal(window.dataLayer.length, 1);
});
