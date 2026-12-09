// Checks for the end-sem features: IGST, sales report, CSV, settings, backup/restore.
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
  return { status: res.status, data, headers: res.headers };
}
const localDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

(async () => {
  for (const page of ['/reports.html', '/settings.html', '/js/reports.js', '/js/settings.js', '/sw.js', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png']) {
    check(`page ${page}`, (await fetch(base + page)).status === 200);
  }
  const manifest = (await call('/manifest.json')).data;
  check('manifest has icons and start page', manifest.icons.length === 2 && manifest.start_url === '/index.html');

  const product = (await call('/api/products', 'POST', { name: 'IGST Item', category: 'Test', price: 10000, gst_percent: 18, stock: 50, low_stock_limit: 2 })).data.id;
  const other = (await call('/api/products', 'POST', { name: 'Cheap Item', category: 'Test', price: 1000, gst_percent: 5, stock: 50, low_stock_limit: 2 })).data.id;

  // IGST
  const igstBill = await call('/api/bills', 'POST', { payment_mode: 'Card', discount_percent: 10, is_interstate: true, customer_name: '=HYPERLINK("x")', items: [{ product_id: product, quantity: 2 }] });
  check('IGST bill saved', igstBill.status === 201, JSON.stringify(igstBill.data));
  const ib = (await call(`/api/bills/${igstBill.data.id}`)).data;
  check('IGST is 32.40, CGST/SGST zero', ib.igst === 3240 && ib.cgst === 0 && ib.sgst === 0 && ib.is_interstate === 1, `${ib.igst}/${ib.cgst}/${ib.sgst}`);
  check('IGST total still 212.40', ib.grand_total === 21240);
  const local = (await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: product, quantity: 1 }, { product_id: other, quantity: 3 }] })).data;
  const lb = (await call(`/api/bills/${local.id}`)).data;
  check('local bill uses CGST + SGST', lb.igst === 0 && lb.cgst + lb.sgst === 1800 + 150 && lb.is_interstate === 0, `${lb.cgst}+${lb.sgst}`);
  const strBill = await call('/api/bills', 'POST', { payment_mode: 'Cash', is_interstate: 'true', items: [{ product_id: other, quantity: 1 }] });
  check('only a real true turns on IGST', (await call(`/api/bills/${strBill.data.id}`)).data.igst === 0);

  // Sales report
  const today = localDate(new Date());
  const all = (await call('/api/bills')).data;
  const todays = all.filter((b) => b.created_at.startsWith(today));
  const report = await call(`/api/reports/sales?from=${today}&to=${today}`);
  check('report loads', report.status === 200);
  const t = report.data.totals;
  check('report bill count matches', t.bill_count === todays.length, `${t.bill_count} vs ${todays.length}`);
  check('report total matches bills', t.grand_total === todays.reduce((s, b) => s + b.grand_total, 0));
  check('report total = subtotal - discount + GST', t.grand_total === t.subtotal - t.discount_amount + t.cgst + t.sgst + t.igst);
  check('report daily row for today', report.data.daily.length === 1 && report.data.daily[0].day === today);
  check('top product is Cheap Item (4 sold), then IGST Item (3)', report.data.top_products[0]?.product_name === 'Cheap Item' && report.data.top_products[0].quantity === 4 && report.data.top_products[1]?.product_name === 'IGST Item' && report.data.top_products[1].quantity === 3, JSON.stringify(report.data.top_products[0]));
  check('payment modes add up', report.data.payment_modes.reduce((s, m) => s + m.grand_total, 0) === t.grand_total);
  const empty = (await call('/api/reports/sales?from=2000-01-01&to=2000-01-31')).data;
  check('empty range gives zeros', empty.totals.bill_count === 0 && empty.totals.grand_total === 0 && empty.daily.length === 0);
  check('missing dates rejected', (await call('/api/reports/sales')).status === 400);
  check('bad date rejected', (await call('/api/reports/sales?from=2026-1-1&to=2026-12-31')).status === 400);
  check('from after to rejected', (await call('/api/reports/sales?from=2026-12-31&to=2026-01-01')).status === 400);

  // CSV
  const csvRes = await fetch(`${base}/api/reports/sales.csv?from=${today}&to=${today}`);
  const csv = await csvRes.text();
  check('CSV is a download', /attachment; filename="sales-/.test(csvRes.headers.get('content-disposition')));
  check('CSV type', csvRes.headers.get('content-type').startsWith('text/csv'));
  const lines = csv.replace(/^﻿/, '').trim().split('\r\n');
  check('CSV has header + one row per bill', lines.length === todays.length + 1, `${lines.length}`);
  check('CSV header', lines[0] === 'Invoice,Date,Customer,Phone,Payment,Subtotal,Discount,CGST,SGST,IGST,Total');
  check('CSV formula made safe', csv.includes(`"'=HYPERLINK(""x"")"`), lines.find((l) => l.includes('HYPERLINK')));
  check('CSV money in rupees', lines.some((l) => l.endsWith(',212.40')));
  check('CSV bad range rejected', (await fetch(`${base}/api/reports/sales.csv?from=x&to=y`)).status === 400);

  // Settings
  const good = { shop_name: 'Keshav General Store', address: 'Bihta, Patna', phone: '+91 90000 00000', gstin: '10abcde1234f1z5' };
  check('save settings', (await call('/api/settings', 'PUT', good)).status === 200);
  const saved = (await call('/api/settings')).data;
  check('settings saved, GSTIN in capitals', saved.shop_name === good.shop_name && saved.gstin === '10ABCDE1234F1Z5');
  check('empty shop name rejected', (await call('/api/settings', 'PUT', { ...good, shop_name: '  ' })).status === 400);
  check('bad GSTIN rejected', (await call('/api/settings', 'PUT', { ...good, gstin: '123' })).status === 400);
  check('empty GSTIN allowed', (await call('/api/settings', 'PUT', { ...good, gstin: '' })).status === 200);
  await call('/api/settings', 'PUT', good);

  // Backup and restore
  const backupRes = await fetch(`${base}/api/settings/backup`);
  check('backup is a download', /attachment; filename="retail-billing-backup-/.test(backupRes.headers.get('content-disposition')));
  const backup = await backupRes.json();
  const snapshot = async () => JSON.stringify({ p: (await call('/api/products')).data, b: (await call('/api/bills')).data, s: (await call('/api/settings')).data });
  check('backup has everything', backup.app === 'retail-billing' && backup.bills.length === all.length && backup.bill_items.length > 0 && backup.settings.length === 1, `${backup.bills.length}`);

  const before = await snapshot();
  const bad = [
    ['not a backup', { hello: 1 }],
    ['wrong version', { ...backup, version: 99 }],
    ['two settings rows', { ...backup, settings: [backup.settings[0], { ...backup.settings[0] }] }],
    ['row missing a field', { ...backup, products: backup.products.map((p, i) => (i === 0 ? { ...p, price: undefined } : p)) }],
    ['item for unknown product', { ...backup, bill_items: [...backup.bill_items, { ...backup.bill_items[0], id: 99999, product_id: 99999 }] }],
    ['negative stock', { ...backup, products: backup.products.map((p, i) => (i === 0 ? { ...p, stock: -5 } : p)) }],
  ];
  for (const [label, body] of bad) {
    const r = await call('/api/settings/restore', 'POST', body);
    check(`restore rejected: ${label}`, r.status === 400, r.data.error);
  }
  check('failed restores changed nothing', (await snapshot()) === before);

  // Change data, then restore the backup and check it comes back exactly.
  await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: other, quantity: 1 }] });
  await call('/api/products', 'POST', { name: 'Added after backup', price: 100, gst_percent: 0, stock: 1, low_stock_limit: 0 });
  await call('/api/settings', 'PUT', { ...good, shop_name: 'Changed' });
  check('data changed after backup', (await snapshot()) !== before);
  const restored = await call('/api/settings/restore', 'POST', backup);
  check('restore works', restored.status === 200 && restored.data.counts.bills === backup.bills.length, JSON.stringify(restored.data));
  check('everything back as in backup', (await snapshot()) === before);
  const next = await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: other, quantity: 1 }] });
  check('new bill after restore gets next number', next.status === 201 && next.data.invoice_no === `INV-${String(backup.bills.length + 1).padStart(4, '0')}`, next.data.invoice_no);

  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
})();
