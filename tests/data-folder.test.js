// Checks how the data is kept in the shop's folder: billing.db, invoice files,
// daily backups, old databases, two tabs saving at once, and the site files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStore } from '../js/data/database.js';
import { createRouter } from '../js/data/router.js';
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
const { dir, call } = await newShop();
await call('/api/settings', 'PUT', { shop_name: 'Asha <Stores>', address: 'Patna', phone: '1', gstin: '' });
const bill = (await call('/api/bills', 'POST', { payment_mode: 'UPI', customer_name: '<script>x</script>', items: [{ product_id: 9, quantity: 2 }] })).data;
{
  const again = createRouter(createStore({ SQL, folder: diskFolder(dir), schemaSql, seedSql }));
  const reopened = await again('GET', `/api/bills/${bill.id}`);
  check('bill is there after reopening the folder', reopened.invoice_no === 'INV-0001' && reopened.items.length === 1);
}

// ---- Invoice files ----
check('invoice file saved in invoices folder', exists(dir, 'invoices/INV-0001.html'));
const invoice = read(dir, 'invoices/INV-0001.html').toString();
check('invoice file has number, shop and total', invoice.includes('INV-0001') && invoice.includes('Asha &lt;Stores&gt;') && invoice.includes('₹106.20'), invoice.match(/₹[\d.,]+/g)?.join(' '));
check('invoice file shows typed HTML as text', !invoice.includes('<script>') && invoice.includes('&lt;script&gt;'));
check('invoice file is a full page with its own styles', invoice.startsWith('<!DOCTYPE html>') && invoice.includes('<style>'));
fs.rmSync(path.join(dir, 'invoices'), { recursive: true });
const rebuilt = await call('/api/settings/invoice-files', 'POST');
check('invoice files can be written again', rebuilt.data.count === 1 && exists(dir, 'invoices/INV-0001.html'));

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
