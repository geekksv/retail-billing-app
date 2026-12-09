// Checks products, billing maths, stock limits, history and dashboard through the data layer.
import { check, finish, newShop } from './helpers.js';

const { call } = await newShop();
const find = async (id) => (await call('/api/products')).data.find((p) => p.id === id);

const seeded = (await call('/api/products')).data;
check('12 sample products', seeded.length === 12, `got ${seeded.length}`);

const created = await call('/api/products', 'POST', { name: 'Test <b>Item</b>', category: 'Test', price: 10000, gst_percent: 18, stock: 10, low_stock_limit: 2 });
check('add product', created.status === 200 && Number.isInteger(created.data.id));
const id = created.data.id;
check('bad product rejected', (await call('/api/products', 'POST', { name: '', price: -1 })).status === 400);
check('bad price rejected', (await call('/api/products', 'POST', { name: 'X', price: 10.5, gst_percent: 0, stock: 1, low_stock_limit: 0 })).status === 400);
check('search works', (await call('/api/products?search=Test')).data.length === 1);

const bill = await call('/api/bills', 'POST', { payment_mode: 'UPI', discount_percent: 10, customer_name: 'Asha', customer_phone: '9876543210', items: [{ product_id: id, quantity: 2 }] });
check('save bill', bill.status === 200 && bill.data.invoice_no === 'INV-0001', JSON.stringify(bill.data));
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
  ['item with no product id', { payment_mode: 'Cash', items: [{ quantity: 1 }] }],
]) {
  const r = await call('/api/bills', 'POST', body);
  check(`rejected: ${label}`, r.status === 400, r.data.error);
}

check('edit price', (await call(`/api/products/${id}`, 'PUT', { name: 'Test Item', category: 'Test', price: 50000, gst_percent: 18, stock: 8, low_stock_limit: 2 })).status === 200);
const old = (await call(`/api/bills/${bill.data.id}`)).data;
check('old invoice unchanged', old.grand_total === 21240 && old.items[0].price === 10000 && old.items[0].product_name.includes('<b>'));
check('edit missing product 404', (await call('/api/products/99999', 'PUT', { name: 'X', price: 1, gst_percent: 0, stock: 1, low_stock_limit: 0 })).status === 404);
check('delete product', (await call(`/api/products/${id}`, 'DELETE')).status === 200);
check('deleted hidden from list', !(await find(id)));
check('delete twice 404', (await call(`/api/products/${id}`, 'DELETE')).status === 404);
check('old invoice survives delete', (await call(`/api/bills/${bill.data.id}`)).status === 200);
check('cannot bill deleted product', (await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: id, quantity: 1 }] })).status === 400);

check('missing bill 404', (await call('/api/bills/99999')).status === 404);
const unknown = await call('/api/nope');
check('unknown address 404', unknown.status === 404 && unknown.data.error === 'Not found');
check('wrong method 404', (await call('/api/dashboard', 'DELETE')).status === 404);
const noBody = await call('/api/bills', 'POST');
check('POST with no body handled', noBody.status === 400, noBody.data.error);
const textBody = await call('/api/products', 'POST', 'hello');
check('POST with text body handled', textBody.status === 400, textBody.data.error);

finish();
