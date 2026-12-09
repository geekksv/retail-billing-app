// Checks products, billing, stock, history and dashboard through the API.
const base = process.env.BASE || 'http://localhost:3100';
let failed = 0;
function check(label, ok, extra = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`);
}
async function call(url, method = 'GET', body) {
  const res = await fetch(base + url, {
    method, headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
const find = async (id) => (await call('/api/products')).data.find((p) => p.id === id);

(async () => {
  for (const page of ['/', '/billing.html', '/products.html', '/history.html', '/invoice.html', '/js/calc.js', '/css/style.css']) {
    check(`page ${page}`, (await fetch(base + page)).status === 200);
  }
  const seeded = (await call('/api/products')).data;
  check('12 sample products', seeded.length === 12, `got ${seeded.length}`);

  const created = await call('/api/products', 'POST', { name: 'Test <b>Item</b>', category: 'Test', price: 10000, gst_percent: 18, stock: 10, low_stock_limit: 2 });
  check('add product', created.status === 201);
  const id = created.data.id;
  check('bad product rejected', (await call('/api/products', 'POST', { name: '', price: -1 })).status === 400);
  check('search works', (await call('/api/products?search=Test')).data.length === 1);

  const bill = await call('/api/bills', 'POST', { payment_mode: 'UPI', discount_percent: 10, customer_name: 'Asha', customer_phone: '9876543210', items: [{ product_id: id, quantity: 2 }] });
  check('save bill', bill.status === 201, JSON.stringify(bill.data));
  const saved = (await call(`/api/bills/${bill.data.id}`)).data;
  check('grand total is 212.40', saved.grand_total === 21240, `got ${saved.grand_total}`);
  check('discount 20.00', saved.discount_amount === 2000);
  check('CGST + SGST 32.40', saved.cgst + saved.sgst === 3240, `${saved.cgst}+${saved.sgst}`);
  check('stock dropped to 8', (await find(id)).stock === 8);
  check('bill in history', (await call('/api/bills?search=Asha')).data.length === 1);
  const today = saved.created_at.slice(0, 10);
  check('date filter match', (await call(`/api/bills?date=${today}`)).data.length >= 1);
  check('date filter miss', (await call('/api/bills?date=2000-01-01')).data.length === 0);
  const dash = (await call('/api/dashboard')).data;
  check('dashboard total', dash.today.sales_total === 21240 && dash.today.bill_count === 1, JSON.stringify(dash.today));
  check('dashboard low stock', dash.low_stock.length === 2, `got ${dash.low_stock.length}`);

  const before = (await call('/api/bills')).data.length;
  const other = seeded[0];
  const tooMuch = await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: other.id, quantity: 1 }, { product_id: id, quantity: 999 }] });
  check('overselling blocked', tooMuch.status === 400, tooMuch.data.error);
  check('no bill saved after block', (await call('/api/bills')).data.length === before);
  check('first item stock rolled back', (await find(other.id)).stock === other.stock);
  const dup = await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: id, quantity: 5 }, { product_id: id, quantity: 5 }] });
  check('duplicate lines cannot oversell', dup.status === 400 && (await find(id)).stock === 8, dup.data.error);

  for (const [label, body] of [
    ['empty bill', { payment_mode: 'Cash', items: [] }],
    ['bad payment', { payment_mode: 'Cheque', items: [{ product_id: id, quantity: 1 }] }],
    ['discount 150', { payment_mode: 'Cash', discount_percent: 150, items: [{ product_id: id, quantity: 1 }] }],
    ['qty 0', { payment_mode: 'Cash', items: [{ product_id: id, quantity: 0 }] }],
    ['qty 1.5', { payment_mode: 'Cash', items: [{ product_id: id, quantity: 1.5 }] }],
    ['bad phone', { payment_mode: 'Cash', customer_phone: '12', items: [{ product_id: id, quantity: 1 }] }],
    ['unknown product', { payment_mode: 'Cash', items: [{ product_id: 99999, quantity: 1 }] }],
  ]) {
    const r = await call('/api/bills', 'POST', body);
    check(`rejected: ${label}`, r.status === 400, r.data.error);
  }

  check('edit price', (await call(`/api/products/${id}`, 'PUT', { name: 'Test Item', category: 'Test', price: 50000, gst_percent: 18, stock: 8, low_stock_limit: 2 })).status === 200);
  const old = (await call(`/api/bills/${bill.data.id}`)).data;
  check('old invoice unchanged', old.grand_total === 21240 && old.items[0].price === 10000 && old.items[0].product_name.includes('<b>'));
  check('delete product', (await call(`/api/products/${id}`, 'DELETE')).status === 200);
  check('deleted hidden from list', !(await find(id)));
  check('old invoice survives delete', (await call(`/api/bills/${bill.data.id}`)).status === 200);
  check('cannot bill deleted product', (await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: id, quantity: 1 }] })).status === 400);

  check('missing bill 404', (await call('/api/bills/99999')).status === 404);
  check('unknown API 404 JSON', (await call('/api/nope')).data.error === 'Not found');
  const bad = await fetch(base + '/api/bills', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  check('malformed JSON is 400', bad.status === 400);
  const noBody = await fetch(base + '/api/bills', { method: 'POST' });
  check('POST with no body handled', noBody.status === 400, String(noBody.status));
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
})();
