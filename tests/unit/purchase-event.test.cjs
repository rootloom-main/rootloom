const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};


const { buildPurchaseEvent } = require(path.join(__dirname, '../../lib/analytics/purchase.ts'));

const order = {
  user_id: 'u1', order_number: 'ORD1', status: 'processing', payment_status: 'completed', payment_id: 'pay_1',
  total: '1049.50', shipping_cost: '50.00', coupon_code: null,
  order_items: [{ product_id: 'p1', quantity: 2, price: '499.75', product: { name: 'Kurta' }, variant: { size: 'M', color: 'Cream' } }],
};

test('paid online order produces a GA4 purchase with numeric amounts', () => {
  assert.deepEqual(buildPurchaseEvent(order, 'u1'), {
    event: 'purchase',
    payment_type: 'online',
    ecommerce: {
      transaction_id: 'ORD1', value: 1049.5, shipping: 50, currency: 'INR',
      items: [{ item_id: 'p1', item_name: 'Kurta', item_variant: 'Cream / M', price: 499.75, quantity: 2 }],
    },
  });
});

test('placed COD order counts as a purchase while payment is pending', () => {
  assert.equal(buildPurchaseEvent({ ...order, payment_status: 'pending', payment_id: 'COD_1_u1' }, 'u1').payment_type, 'cod');
});

test('unpaid, failed, cancelled, foreign and signed-out orders are not purchases', () => {
  assert.equal(buildPurchaseEvent({ ...order, payment_status: 'pending', payment_id: null }, 'u1'), null);
  assert.equal(buildPurchaseEvent({ ...order, payment_status: 'failed' }, 'u1'), null);
  assert.equal(buildPurchaseEvent({ ...order, status: 'cancelled' }, 'u1'), null);
  assert.equal(buildPurchaseEvent(order, 'someone-else'), null);
  assert.equal(buildPurchaseEvent(order, null), null);
  assert.equal(buildPurchaseEvent(null, 'u1'), null);
});
