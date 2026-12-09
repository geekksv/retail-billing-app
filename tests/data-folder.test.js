// Checks how the data is kept in the shop's folder: billing.db, invoice files,
// daily backups, old databases, two tabs saving at once, and the site files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../js/data/database.js';
import { createRouter } from '../js/data/router.js';
import { calculateBill } from '../js/calc.js';
import { localDate } from '../js/format.js';
import { SQL, check, diskFolder, finish, newShop, schemaSql, seedSql, tempFolder } from './helpers.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (dir, file) => fs.readFileSync(path.join(dir, file));
const exists = (dir, file) => fs.existsSync(path.join(dir, file));

// ---- A new folder ----
{
  const dir = tempFolder();
  const store = createStore({ SQL, folder: diskFolder(dir), schemaSql, seedSql });
  check('empty folder has no data', !(await store.hasData()));
  const call = createRouter(store);
  let error;
  try { await call('GET', '/api/products'); } catch (e) { error = e; }
  check('using a folder without data gives a clear message', error?.status === 409 && error.message.includes('billing.db'), error?.message);
  await store.create({ sample: true });
  check('sample shop creates billing.db', exists(dir, 'billing.db') && (await store.hasData()));
  error = undefined;
  try { await store.create({ sample: true }); } catch (e) { error = e; }
  check('cannot create a shop twice in one folder', error?.status === 400);
  check('only billing.db at first', fs.readdirSync(dir).join() === 'billing.db', fs.readdirSync(dir).join());
}
{
  const { call } = await newShop({ sample: false });
  check('empty shop has no products', (await call('/api/products')).data.length === 0);
  check('empty shop has default details', (await call('/api/settings')).data.shop_name === 'My Shop');
}

// ---- Data stays in the folder ----
const { dir, call, store } = await newShop();
await call('/api/settings', 'PUT', { shop_name: 'Asha <Stores>', address: 'Patna', phone: '1', gstin: '' });
const bill = (await call('/api/bills', 'POST', { payment_mode: 'UPI', customer_name: '<script>x</script>', items: [{ product_id: 9, quantity: 2 }] })).data;
{
  const again = createRouter(createStore({ SQL, folder: diskFolder(dir), schemaSql, seedSql }));
  const reopened = await again('GET', `/api/bills/${bill.id}`);
  check('bill is there after reopening the folder', reopened.invoice_no === 'INV-0001' && reopened.items.length === 1);
}

// ---- Invoice files ----
// Saving a bill writes only billing.db (fast); the pages then write missing invoice files.
check('saving a bill writes only billing.db', !exists(dir, 'invoices'), fs.readdirSync(dir).join());
const missing = await store.invoiceFiles();
check('missing invoice file found', missing.length === 1 && missing[0].path === 'invoices/INV-0001.html');
const progress = [];
await store.writeInvoiceFiles(missing, (done, total) => progress.push(`${done}/${total}`));
check('invoice file saved in invoices folder', exists(dir, 'invoices/INV-0001.html') && progress.join() === '1/1', progress.join());
check('nothing missing once written', (await store.invoiceFiles()).length === 0);
const invoice = read(dir, 'invoices/INV-0001.html').toString();
check('invoice file has number, shop and total', invoice.includes('INV-0001') && invoice.includes('Asha &lt;Stores&gt;') && invoice.includes('₹106.20'), invoice.match(/₹[\d.,]+/g)?.join(' '));
check('invoice file shows typed HTML as text', !invoice.includes('<script>') && invoice.includes('&lt;script&gt;'));
check('invoice file is a full page with its own styles', invoice.startsWith('<!DOCTYPE html>') && invoice.includes('<style>'));
check('all invoice files can be written again', (await store.invoiceFiles({ all: true })).length === 1);
await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
fs.rmSync(path.join(dir, 'invoices/INV-0001.html'));
const gaps = (await store.invoiceFiles()).map((file) => file.path);
check('only the missing invoice files are written', gaps.join() === 'invoices/INV-0001.html,invoices/INV-0002.html,invoices/INV-0003.html', gaps.join());
await store.writeInvoiceFiles(await store.invoiceFiles());
check('invoices folder complete again', fs.readdirSync(path.join(dir, 'invoices')).length === 3);

// ---- Reading never changes the file; a failed save leaves it exactly as it was ----
{
  const before = read(dir, 'billing.db');
  await call('/api/products');
  await call('/api/dashboard');
  check('reading does not change billing.db', read(dir, 'billing.db').equals(before));
  const failed = await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }, { product_id: 8, quantity: 9999 }] });
  check('failed bill is rejected', failed.status === 400);
  check('failed bill leaves billing.db exactly as it was', read(dir, 'billing.db').equals(before));
  const badRestore = await call('/api/settings/restore', 'POST', { app: 'retail-billing', version: 1, settings: [], products: [], bills: [], bill_items: [] });
  check('failed restore leaves billing.db exactly as it was', badRestore.status === 400 && read(dir, 'billing.db').equals(before));
}

// ---- Rules inside the database still work after many saves ----
{
  for (let i = 0; i < 3; i++) await call('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
  const backup = JSON.parse((await call('/api/settings/backup')).data.content);
  const broken = { ...backup, bill_items: [...backup.bill_items, { ...backup.bill_items[0], id: 999, product_id: 999 }] };
  const r = await call('/api/settings/restore', 'POST', broken);
  check('foreign keys still checked after saving', r.status === 400 && r.data.error.includes('FOREIGN KEY'), r.data.error);
}

// ---- Daily backups ----
{
  let day = new Date(2026, 11, 1, 10, 0, 0);
  const { dir: shop, call: dayCall } = await newShop({ now: () => day });
  const firstFile = read(shop, 'billing.db');
  await dayCall('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
  check('first change of the day makes a backup', exists(shop, 'backups/billing-2026-12-01.db'));
  check('backup is the file as it was before the change', read(shop, 'backups/billing-2026-12-01.db').equals(firstFile));
  await dayCall('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
  check('second change the same day keeps the first backup', read(shop, 'backups/billing-2026-12-01.db').equals(firstFile));
  for (let d = 2; d <= 10; d++) {
    day = new Date(2026, 11, d, 10, 0, 0);
    await dayCall('/api/bills', 'POST', { payment_mode: 'Cash', items: [{ product_id: 1, quantity: 1 }] });
  }
  const kept = fs.readdirSync(path.join(shop, 'backups')).sort();
  check('only the last 7 daily backups are kept', kept.length === 7 && kept[0] === 'billing-2026-12-04.db' && kept[6] === 'billing-2026-12-10.db', kept.join(' '));
  const bills = (await dayCall('/api/bills')).data;
  check('bill dates use the computer\'s own date and time', bills[0].created_at === '2026-12-10 10:00:00', bills[0].created_at);
  const dash = (await dayCall('/api/dashboard')).data;
  check('dashboard "today" uses the computer\'s own date', dash.today.bill_count === 1, JSON.stringify(dash.today));
}

// ---- Two tabs saving at the same time ----
{
  const { dir: shop } = await newShop();
  const tab = () => createRouter(createStore({ SQL, folder: diskFolder(shop), schemaSql, seedSql }));
  const [tabA, tabB] = [tab(), tab()];
  const saves = [];
  for (let i = 0; i < 10; i++) {
    const tabToUse = i % 2 ? tabA : tabB;
    saves.push(tabToUse('POST', '/api/bills', { payment_mode: 'Cash', items: [{ product_id: 5, quantity: 1 }] }));
  }
  const results = await Promise.all(saves);
  const numbers = new Set(results.map((r) => r.invoice_no));
  const bills = await tabA('GET', '/api/bills');
  const sugar = (await tabB('GET', '/api/products')).find((p) => p.id === 5);
  check('two tabs: no bill is lost', bills.length === 10, `${bills.length}`);
  check('two tabs: every invoice number is different', numbers.size === 10);
  check('two tabs: stock went down by exactly 10', sugar.stock === 40, `${sugar.stock}`);
}

// ---- A database from the mid-sem version (no IGST columns) ----
{
  const shop = tempFolder();
  const oldSchema = schemaSql.replace(/\s*is_interstate[^\n]*\n/, '\n').replace(/\s*igst\s+INTEGER[^\n]*\n/, '\n');
  const old = new SQL.Database();
  old.exec(oldSchema);
  old.exec(seedSql);
  old.exec(`INSERT INTO bills (invoice_no, created_at, payment_mode, subtotal, discount_amount, cgst, sgst, grand_total)
            VALUES ('INV-0001', '2026-11-02 23:59:17', 'Cash', 5800, 0, 0, 0, 5800)`);
  old.exec("INSERT INTO bill_items (bill_id, product_id, product_name, price, gst_percent, quantity, line_total) VALUES (1, 1, 'Toned Milk 1L', 5800, 0, 1, 5800)");
  const hadIgst = old.exec('PRAGMA table_info(bills)')[0].values.some((c) => c[1] === 'igst');
  fs.writeFileSync(path.join(shop, 'billing.db'), old.export());
  old.close();
  check('test database really is the old kind', !hadIgst);
  const oldCall = createRouter(createStore({ SQL, folder: diskFolder(shop), schemaSql, seedSql }));
  const oldBill = await oldCall('GET', '/api/bills/1');
  check('old database opens and old bill is unchanged', oldBill.grand_total === 5800 && oldBill.igst === 0 && oldBill.is_interstate === 0);
  const newBill = await oldCall('POST', '/api/bills', { payment_mode: 'Card', is_interstate: true, items: [{ product_id: 2, quantity: 1 }] });
  check('IGST bill can be saved in an old database', newBill.invoice_no === 'INV-0002' && (await oldCall('GET', '/api/bills/2')).igst === 280);
}

// ---- Sample shop with five weeks of sales ----
{
  const now = new Date(2026, 11, 20, 18, 30, 0);
  const shop = tempFolder();
  const store = createStore({ SQL, folder: diskFolder(shop), schemaSql, seedSql, now: () => now });
  await store.create({ sample: true, sales: true });
  const sample = createRouter(store);
  const bills = await sample('GET', '/api/bills');
  const days = new Set(bills.map((bill) => bill.created_at.slice(0, 10)));
  check('sample shop has many bills', bills.length > 150, `${bills.length}`);
  check('sample sales on every one of the last 35 days', days.size === 35 && [...days].sort()[0] === '2026-11-16' && [...days].sort().at(-1) === '2026-12-20', `${days.size} days`);
  check('no sample bill is in the future', bills.every((bill) => bill.created_at <= '2026-12-20 18:30:00'));
  check('creating the sample shop writes only billing.db (fast)', fs.readdirSync(shop).join() === 'billing.db', fs.readdirSync(shop).join());
  const sampleInvoices = await store.invoiceFiles();
  check('every sample bill gets an invoice file to write', sampleInvoices.length === bills.length);
  await store.writeInvoiceFiles(sampleInvoices.slice(0, 50));
  check('half-way: the rest are still found as missing', (await store.invoiceFiles()).length === bills.length - 50);
  await store.writeInvoiceFiles(await store.invoiceFiles());
  check('every sample bill has an invoice file', fs.readdirSync(path.join(shop, 'invoices')).length === bills.length);
  const products = await sample('GET', '/api/products');
  const seedStock = { 'Toned Milk 1L': 40, 'Sunflower Oil 1L': 4, 'Chocolate Biscuits': 3, 'Bath Soap 100g': 35 };
  check('stock left is the sample stock', Object.entries(seedStock).every(([name, stock]) => products.find((p) => p.name === name).stock === stock));
  let wrong = 0;
  for (const { id } of bills) {
    const bill = await sample('GET', `/api/bills/${id}`);
    const totals = calculateBill(bill.items, bill.discount_percent, bill.is_interstate === 1);
    if (totals.grand_total !== bill.grand_total || totals.cgst !== bill.cgst || totals.igst !== bill.igst) wrong++;
  }
  check('every sample bill adds up exactly', wrong === 0, `${wrong} wrong`);
  check('sample has local and interstate bills, all payment modes', bills.some((b) => b.is_interstate) && bills.some((b) => !b.is_interstate) && new Set(bills.map((b) => b.payment_mode)).size === 3);
  const again = tempFolder();
  await createStore({ SQL, folder: diskFolder(again), schemaSql, seedSql, now: () => now }).create({ sample: true, sales: true });
  check('sample sales are the same every time', read(again, 'billing.db').equals(read(shop, 'billing.db')));

  // Dashboard numbers on the sample shop
  const dash = await sample('GET', '/api/dashboard');
  const sum = (list, key) => list.reduce((total, row) => total + row[key], 0);
  const monthBills = bills.filter((b) => b.created_at >= '2026-12-01');
  check('dashboard all time = all bills', dash.all_time.bill_count === bills.length && dash.all_time.sales_total === sum(bills, 'grand_total'));
  check('dashboard this month = bills since the 1st', dash.this_month.bill_count === monthBills.length && dash.this_month.sales_total === sum(monthBills, 'grand_total') && dash.this_month.from === '2026-12-01');
  check('dashboard GST this month', dash.this_month.gst === monthBills.reduce((t, b) => t + b.cgst + b.sgst + b.igst, 0));
  check('dashboard today and yesterday', dash.today.bill_count === bills.filter((b) => b.created_at.startsWith('2026-12-20')).length && dash.yesterday.bill_count === bills.filter((b) => b.created_at.startsWith('2026-12-19')).length);
  check('chart: 14 days in order, ending today', dash.last_days.length === 14 && dash.last_days[0].day === '2026-12-07' && dash.last_days[13].day === '2026-12-20');
  check('chart days add up', sum(dash.last_days, 'bill_count') === bills.filter((b) => b.created_at >= '2026-12-07').length);
  check('payment modes add up to the month', sum(dash.payment_modes, 'sales_total') === dash.this_month.sales_total);
  check('top 5 products, biggest sales first', dash.top_products.length === 5 && dash.top_products.every((p, i, all) => i === 0 || all[i - 1].amount >= p.amount));
  check('stock value = price x stock', dash.stock.stock_value === products.reduce((t, p) => t + p.price * p.stock, 0) && dash.stock.product_count === 12 && dash.stock.out_of_stock === 0);
  check('2 low-stock items', dash.low_stock.length === 2);
}
{
  const { call: emptyCall } = await newShop({ sample: false });
  const dash = (await emptyCall('/api/dashboard')).data;
  check('empty shop dashboard: zeros, 14 empty chart days', dash.all_time.bill_count === 0 && dash.all_time.first_bill === null && dash.last_days.length === 14 && dash.last_days.every((d) => d.sales_total === 0) && dash.stock.stock_value === 0);
  check('empty shop dashboard date is today', dash.last_days[13].day === localDate(new Date()));
}

// ---- Site files (what GitHub Pages serves) ----
{
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  const cached = [...sw.matchAll(/'\.\/([^']*)'/g)].map((m) => m[1]).filter(Boolean);
  const missing = cached.filter((file) => !fs.existsSync(path.join(root, file)));
  check('every file the app keeps offline exists', cached.length > 20 && missing.length === 0, missing.join(' '));
  const jsFiles = ['js', 'js/data'].flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.js')).map((f) => `${d}/${f}`));
  const notCached = jsFiles.filter((file) => !cached.includes(file));
  check('every script is kept offline', notCached.length === 0, notCached.join(' '));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  check('manifest uses relative paths', manifest.start_url === './index.html' && manifest.scope === './' && manifest.icons.every((i) => !i.src.startsWith('/')));
  const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  check('7 pages', pages.length === 7, pages.join(' '));
  for (const page of pages) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    const absolute = html.match(/(?:href|src)="\/[^"]*"/g);
    const ok = !absolute && html.includes('<script src="lib/sql-wasm.js"></script>') && /<script type="module" src="js\/\w+\.js"><\/script>/.test(html);
    check(`${page}: relative links, loads SQLite and its script`, ok, absolute?.join(' ') ?? '');
  }
}

finish();
