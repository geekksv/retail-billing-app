// Opens the app in Chrome (headless), connects a data folder, fills forms, clicks buttons
// and checks the pages. It starts its own copy of the app at
// http://localhost:3100/retail-billing-app/ (the same kind of address as GitHub Pages).
// Needs Google Chrome installed in its usual place (or set CHROME to its path).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = process.env.SHOTS || path.join(here, 'shots');
// Kept in the system temp folder: a long folder path breaks Chrome's cache on Windows.
const profile = process.env.PROFILE || path.join(os.tmpdir(), 'rb-test-chrome');
const downloads = path.join(os.tmpdir(), 'rb-test-downloads');
for (const folder of [profile, downloads]) fs.rmSync(folder, { recursive: true, force: true }); // fresh every run
fs.mkdirSync(shots, { recursive: true });
fs.mkdirSync(downloads, { recursive: true });
const PORT = 3100;
// Set BASE to test another copy, for example the live site:
// BASE=https://geekksv.github.io/retail-billing-app npm run test:browser
const base = process.env.BASE || `http://localhost:${PORT}/retail-billing-app`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let server;
let chrome;

const CHROME = process.env.CHROME || {
  win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  linux: '/usr/bin/google-chrome',
}[process.platform];

let failed = 0;
const check = (label, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`); };

(async () => {
  if (!process.env.BASE) {
    server = spawn(process.execPath, [path.join(here, 'serve.js')], { env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  }
  for (let i = 0; i < 40; i++) {
    try { if ((await fetch(`${base}/`)).ok) break; } catch {}
    await wait(100);
  }
  chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`, '--disable-gpu', 'about:blank',
  ], { stdio: 'ignore' });

  let target;
  for (let i = 0; i < 40 && !target; i++) {
    try { target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find((t) => t.type === 'page'); } catch {}
    if (!target) await wait(250);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => { ws.onopen = r; });

  let nextId = 1;
  const pending = new Map();
  const errors = [];
  let onLoad = null;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
    if (msg.method === 'Page.loadEventFired' && onLoad) onLoad();
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
    if (msg.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: true });
  };
  const send = (method, params = {}) => new Promise((r) => {
    const id = nextId++;
    pending.set(id, r);
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  // The tests can't click the folder picker, so the app uses the browser's own private
  // storage as the data folder (see js/folder.js). Everything else works the same.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('rb-test-folder', 'browser')` });
  await send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads });

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  const nav = async (url) => {
    const loaded = new Promise((r) => { onLoad = r; });
    await send('Page.navigate', { url: base + url });
    await loaded;
    await settle();
  };
  // Waits until the page has connected to the data folder and loaded its data.
  const settle = async () => {
    await ev(`Promise.race([import(new URL('js/api.js', location.href)).then((m) => m.dataFolderName()), new Promise((r) => setTimeout(r, 15000))])`);
    await wait(300);
  };
  const connectShown = () => ev(`document.getElementById('connect')?.querySelector('h1')?.textContent ?? ''`);
  // Waits (up to 15 seconds) until the connect screen shows this title.
  const connectWait = async (title) => {
    for (let i = 0; i < 150 && (await connectShown()) !== title; i++) await wait(100);
    return connectShown();
  };
  const connectClick = async (label) => {
    const before = await connectShown();
    await ev(`[...document.querySelectorAll('#connect button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
    for (let i = 0; i < 150 && (await connectShown()) === before; i++) await wait(100);
  };
  const folderFiles = (sub = '') => ev(`(async () => {
    let dir = await navigator.storage.getDirectory();
    if (${JSON.stringify(sub)}) dir = await dir.getDirectoryHandle(${JSON.stringify(sub)});
    const names = [];
    for await (const [name, handle] of dir.entries()) names.push(handle.kind === 'file' ? name : name + '/');
    return names.sort();
  })()`);
  // Waits (up to 60 seconds) until the invoices folder has this many files.
  const waitForInvoices = async (count) => {
    for (let i = 0; i < 600; i++) {
      const files = await folderFiles('invoices').catch(() => []);
      if (files.length >= count) return files;
      await wait(100);
    }
    return folderFiles('invoices').catch(() => []);
  };
  const fileStatus = () => ev(`(() => { const s = document.querySelector('.file-status'); return s && !s.hidden ? s.textContent : ''; })()`);
  // Counts how many downloads the page starts (Chrome itself blocks repeated ones,
  // so counting the files would not show a button that downloads twice).
  const countDownloads = () => ev(`(() => {
    window.downloadsStarted = 0;
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      if (this.download) window.downloadsStarted++;
      return click.call(this);
    };
  })()`);
  const downloaded = async (pattern) => {
    for (let i = 0; i < 30; i++) {
      const file = fs.readdirSync(downloads).find((name) => pattern.test(name) && !name.endsWith('.crdownload'));
      if (file) return path.join(downloads, file);
      await wait(100);
    }
    return null;
  };
  const setSize = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
  const shot = async (name) => {
    const { result } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(`${shots}/${name}.png`, Buffer.from(result.data, 'base64'));
  };
  const set = (sel, value) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
  const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);
  // Asks the app's data layer directly, the same way the pages do.
  const appData = (url) => ev(`import(new URL('js/api.js', location.href)).then((m) => m.api(${JSON.stringify(url)}))`);
  const enter = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}))`);

  await setSize(1280);

  // ---- Connecting the data folder ----
  {
    const loaded = new Promise((r) => { onLoad = r; });
    await send('Page.navigate', { url: base + '/index.html' });
    await loaded;
    await wait(800);
  }
  const started = Date.now();
  check('first visit asks for a data folder', (await connectWait('Connect your data folder')) === 'Connect your data folder', await connectShown());
  check('connect screen shows quickly', Date.now() - started < 2500, `${Date.now() - started} ms`);
  const step = () => ev(`document.querySelector('#connect .welcome-steps .current')?.textContent.trim() ?? ''`);
  check('welcome page covers the whole app (no menu, no dashboard)', await ev(`(() => { const top = document.elementFromPoint(20, 20); const mid = document.elementFromPoint(innerWidth / 2, innerHeight - 30); return !!top?.closest('#connect') && !!mid?.closest('#connect'); })()`));
  check('one main button: Connect folder', (await ev(`[...document.querySelectorAll('#connect .btn.main')].map((b) => b.textContent.trim()).join()`)) === 'Connect folder');
  check('step 1 of 3 is marked', (await step()).endsWith('Connect a folder'), await step());
  await shot('connect');
  await connectClick('Connect folder');
  check('empty folder asks how to start', (await connectWait('Start your shop')) === 'Start your shop', await connectShown());
  check('step 2 of 3 is marked, step 1 done', (await step()).endsWith('Choose your data') && (await ev(`document.querySelector('#connect .welcome-steps .done')?.textContent.includes('Connect a folder')`)), await step());
  await shot('connect-start');
  // Writing to a real folder is slower than to the browser's own storage, because the
  // browser checks every file it writes. Make every write slow here, to check the app
  // never waits for the invoice files.
  await ev(`localStorage.setItem('rb-test-write-delay', '60')`);
  const creating = Date.now();
  await connectClick('Try the sample shop');
  await settle();
  check('connect screen closes', (await connectShown()) === '');
  check('sample shop opens quickly even on a slow folder', Date.now() - creating < 5000, `${Date.now() - creating} ms`);

  // The sample shop comes with about five weeks of sales. Later checks count from here.
  const start = await appData('/api/dashboard');
  const startBills = start.all_time.bill_count;
  const startToday = start.today.bill_count;
  const startMonth = start.this_month.bill_count;
  const invoiceName = (n) => `INV-${String(n).padStart(4, '0')}.html`;
  check('sample shop has five weeks of sales', startBills > 150 && startToday >= 1 && start.all_time.first_bill.slice(0, 10) < start.last_days[0].day, `${startBills} bills, ${startToday} today`);
  await wait(500);
  check('invoice files are saved in the background', /^Saving invoice files to your folder: \d+ of \d+$/.test(await fileStatus()), await fileStatus());

  // ---- Dashboard ----
  const tiles = await ev(`[...document.querySelectorAll('.stats .stat-value')].map((e) => e.textContent.trim())`);
  check('8 stat tiles, all filled', tiles.length === 8 && tiles.every((value) => value && value !== '-'), tiles.join(' | '));
  check('low-stock tile is 2', (await text('#lowStockCount')) === '2');
  check('bills today shown', (await text('#todayBills')) === String(startToday));
  check('average bill = all-time sales / bills', (await text('#averageBill')) === await ev(`'₹' + (Math.round(${start.all_time.sales_total} / ${startBills}) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })`));
  check('chart has 14 days', (await ev(`document.querySelectorAll('#salesChart .chart-column').length`)) === 14 && (await ev(`document.querySelectorAll('#salesChart .chart-labels span').length`)) === 14);
  check('chart bars fit inside the chart', await ev(`[...document.querySelectorAll('.chart-bar')].every((bar) => bar.offsetHeight <= bar.parentElement.offsetHeight && bar.offsetHeight > 0)`));
  check('chart labels the best day only', (await ev(`document.querySelectorAll('#salesChart .chart-value').length`)) === 1);
  await ev(`document.querySelector('.chart-column:last-child').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`);
  const tip = await ev(`(() => { const t = document.querySelector('.chart-tip'); return t.hidden ? '' : t.textContent; })()`);
  check('hovering a day shows its sales and bills', tip.includes('₹') && tip.includes(`${startToday} bill`), tip);
  check('top products this month', (await ev(`document.querySelectorAll('#topProducts tr').length`)) === 5);
  check('payment modes this month add up to 100%', await ev(`(() => { const s = [...document.querySelectorAll('.meter-note')].map((e) => parseInt(e.textContent)); return s.length >= 2 && Math.abs(s.reduce((a, b) => a + b, 0) - 100) <= 2; })()`));
  check('recent bills: 5', (await ev(`document.querySelectorAll('#recentBills tr').length`)) === 5);
  await ev(`document.querySelector('.chart-column:last-child').dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }))`);
  await shot('dashboard-sample');

  // Reload while invoice files are still being written: the next page carries on.
  const partWay = (await folderFiles('invoices')).length;
  check('invoice files still being written', partWay > 0 && partWay < startBills, `${partWay} of ${startBills}`);
  await nav('/');
  check('after reload it carries on with the rest', (await fileStatus()).startsWith('Saving invoice files'), await fileStatus());
  check('every sample bill gets its invoice file', (await waitForInvoices(startBills)).length === startBills);
  await wait(300);
  check('done note shown', (await fileStatus()).startsWith('All invoice files saved'), await fileStatus());
  await wait(3000);
  check('note goes away', (await fileStatus()) === '');
  check('folder has billing.db and invoices', (await folderFiles()).join() === 'billing.db,invoices/', (await folderFiles()).join());
  await ev(`localStorage.removeItem('rb-test-write-delay')`);
  await nav('/products.html');
  check('folder remembered on the next page', (await connectShown()) === '');

  // Products page through the real form
  check('products listed', (await ev(`document.querySelectorAll('#productRows tr').length`)) === 12);
  check('low stock rows highlighted', (await ev(`document.querySelectorAll('#productRows tr.low-stock').length`)) === 2);
  const cancelShown = `getComputedStyle(document.getElementById('cancelEdit')).display !== 'none'`;
  check('cancel hidden when adding', !(await ev(cancelShown)));
  await shot('products');
  await set('#name', '<img src=x onerror="window.hacked=1">');
  await set('#category', 'Test');
  await set('#price', '100');
  await set('#gstPercent', '18');
  await set('#stock', '3');
  await click('#submitButton');
  await wait(400);
  check('add through form', (await text('#message')) === 'Product added');
  check('typed HTML shown as text', !(await ev('!!window.hacked')) && (await ev(`document.querySelectorAll('#productRows img').length`)) === 0);
  await set('#search', 'onerror');
  await wait(300);
  check('search filters table', (await ev(`document.querySelectorAll('#productRows tr').length`)) === 1);
  await click('[data-edit]');
  check('edit fills form', (await ev(`document.getElementById('price').value`)) === '100.00');
  check('cancel shown when editing', await ev(cancelShown));
  await set('#price', '250');
  await click('#submitButton');
  await wait(400);
  check('edit saved', (await text('#productRows')).includes('₹250.00'));
  await click('[data-delete]');
  await wait(500);
  check('delete through page', (await ev(`document.querySelectorAll('#productRows .empty').length`)) === 1);

  // Billing page
  await nav('/billing.html');
  check('save disabled when empty', await ev(`document.getElementById('saveBill').disabled`));
  check('zero discount has no minus sign', (await text('#discountAmount')) === '₹0.00');
  await set('#search', 'soap');
  await wait(100);
  await enter('#search');
  await wait(100);
  check('Enter adds product', (await ev(`document.querySelectorAll('.qty-input').length`)) === 1);
  await set('.qty-input', '2');
  await set('#discount', '10');
  await wait(100);
  check('live total 95.58', (await text('#grandTotal')) === '₹95.58', await text('#grandTotal'));
  await set('.qty-input', '999');
  await wait(100);
  check('quantity capped to stock', (await ev(`document.querySelector('.qty-input').value`)) === '35' && (await text('#message')).includes('Only 35'));
  await set('.qty-input', '2');
  await set('#search', 'toothpaste');
  await wait(100);
  await click('.search-result');
  await wait(100);
  await click('[data-remove]');
  await wait(100);
  check('remove updates cart', (await ev(`document.querySelectorAll('.qty-input').length`)) === 1);
  await click('.search-result');
  await wait(100);
  await set('#search', 'oil');
  await wait(100);
  await click('.search-result');
  await wait(100);
  await set('#customerName', 'Asha Kumari');
  await set('#customerPhone', '9876543210');
  await set('#paymentMode', 'UPI');
  await shot('billing');
  const screenTotal = await text('#grandTotal');

  const loaded = new Promise((r) => { onLoad = r; });
  await click('#saveBill');
  await loaded;
  await settle();
  check('goes to invoice', (await ev('location.pathname')) === '/retail-billing-app/invoice.html');
  check('invoice total matches billing screen', (await text('#invoice .grand span:last-child')) === screenTotal, screenTotal);
  await shot('invoice');
  await send('Emulation.setEmulatedMedia', { media: 'print' });
  check('print hides nav and buttons', await ev(`getComputedStyle(document.querySelector('.navbar')).display === 'none' && getComputedStyle(document.querySelector('.page-header')).display === 'none'`));
  await shot('invoice-print');
  await send('Emulation.setEmulatedMedia', { media: '' });

  // Second bill, so the history and dashboard have something to show
  await nav('/billing.html');
  await set('#search', 'rice');
  await wait(100);
  await enter('#search');
  {
    const loaded = new Promise((r) => { onLoad = r; });
    await click('#saveBill');
    await loaded;
    await settle();
  }

  await nav('/history.html');
  check('history shows the 2 new bills too', (await ev(`document.querySelectorAll('#billRows tr').length`)) === startBills + 2);
  await set('#search', 'Asha');
  await wait(300);
  check('history search', (await ev(`document.querySelectorAll('#billRows tr').length`)) === 1);
  await click('#clearFilters');
  await wait(300);
  await shot('history');

  await nav('/');
  check('dashboard bills today', (await text('#todayBills')) === String(startToday + 2), await text('#todayBills'));
  check('dashboard all-time bill count', (await text('#allTimeNote')).startsWith(`${(startBills + 2).toLocaleString('en-IN')} bills`), await text('#allTimeNote'));
  await shot('dashboard');

  await nav('/invoice.html');
  check('invoice without id shows message', (await text('#message')) === 'No bill selected');
  await nav('/invoice.html?id=999');
  check('invoice missing bill shows message', (await text('#message')) === 'Bill not found');

  // ---- End-sem features ----
  // IGST bill
  await nav('/billing.html');
  check('IGST row hidden at first', await ev(`document.getElementById('igstRow').hidden && !document.getElementById('cgstRow').hidden`));
  await set('#search', 'shampoo');
  await wait(100);
  await enter('#search');
  await wait(100);
  await set('#customerName', 'Ravi Traders');
  await click('#interstate');
  await wait(100);
  check('IGST shown, CGST/SGST hidden', await ev(`!document.getElementById('igstRow').hidden && document.getElementById('cgstRow').hidden && document.getElementById('sgstRow').hidden`));
  check('IGST on ₹180 at 18% is ₹32.40', (await text('#igst')) === '₹32.40', await text('#igst'));
  check('IGST bill total ₹212.40', (await text('#grandTotal')) === '₹212.40', await text('#grandTotal'));
  await shot('billing-igst');
  {
    const loaded = new Promise((r) => { onLoad = r; });
    await click('#saveBill');
    await loaded;
    await settle();
  }
  const invoiceText = await text('#invoice');
  check('IGST invoice shows IGST only', invoiceText.includes('IGST') && !invoiceText.includes('CGST') && invoiceText.includes('₹212.40'));
  await shot('invoice-igst');

  // ---- The data folder ----
  const igstId = startBills + 3;
  const invoiceFiles = await waitForInvoices(igstId);
  check('every bill saved as an invoice file', invoiceFiles.length === igstId && invoiceFiles.at(-1) === invoiceName(igstId), invoiceFiles.at(-1));
  check('folder has billing.db, backups and invoices', (await folderFiles()).join() === 'backups/,billing.db,invoices/', (await folderFiles()).join());
  check('daily backup kept', (await folderFiles('backups')).length === 1);
  const invoiceFile = await ev(`navigator.storage.getDirectory().then((d) => d.getDirectoryHandle('invoices')).then((d) => d.getFileHandle('${invoiceName(igstId)}')).then((f) => f.getFile()).then((f) => f.text())`);
  check('invoice file has the IGST bill', invoiceFile.includes(invoiceName(igstId).replace('.html', '')) && invoiceFile.includes('Ravi Traders') && invoiceFile.includes('IGST') && invoiceFile.includes('₹212.40'));

  // Settings
  await nav('/settings.html');
  check('settings shows the connected folder', !['', '-'].includes(await text('#folderName')), await text('#folderName'));
  check('settings loaded', (await ev(`document.getElementById('shopName').value`)) === 'Sample Retail Store');
  await set('#gstin', '123');
  await click('button[type=submit]');
  await wait(300);
  check('bad GSTIN shows error', (await text('#message')).startsWith('GSTIN must be'));
  await set('#gstin', '10AAAAA0000A1Z5');
  await set('#address', 'Bihta, Patna, Bihar');
  await click('button[type=submit]');
  await wait(300);
  check('settings saved', (await text('#message')) === 'Shop details saved');
  await click('#saveInvoiceFiles');
  for (let i = 0; i < 100 && !/^\d+ invoice files saved/.test(await text('#message')); i++) await wait(100);
  check('Save All Invoice Files writes every invoice again', (await text('#message')) === `${igstId} invoice files saved in the invoices folder`, await text('#message'));
  const rewritten = await ev(`navigator.storage.getDirectory().then((d) => d.getDirectoryHandle('invoices')).then((d) => d.getFileHandle('INV-0001.html')).then((f) => f.getFile()).then((f) => f.text())`);
  check('rewritten invoice has the new shop address', rewritten.includes('Bihta, Patna, Bihar'));
  await shot('settings');

  // Backup through the page's button, then restore through the file box
  await countDownloads();
  await click('#downloadBackup');
  const backupFile = await downloaded(/^retail-billing-backup-\d{4}-\d{2}-\d{2}\.json$/);
  await wait(500);
  check('one click, one download (after saving details twice)', (await ev('window.downloadsStarted')) === 1, String(await ev('window.downloadsStarted')));
  check('backup downloaded', !!backupFile && JSON.parse(fs.readFileSync(backupFile, 'utf8')).bills.length === igstId);
  await set('#shopName', 'Changed Name');
  await click('button[type=submit]');
  await wait(300);
  const { root } = await send('DOM.getDocument').then((r) => r.result);
  const { nodeId } = (await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#restoreFile' })).result;
  await send('DOM.setFileInputFiles', { nodeId, files: [backupFile] });
  await wait(800);
  check('restore through page', (await text('#message')).startsWith(`Backup restored: 13 products and ${igstId} bills`), await text('#message'));
  check('shop name back after restore', (await ev(`document.getElementById('shopName').value`)) === 'Sample Retail Store');

  // New invoice header uses the saved details
  await nav(`/invoice.html?id=${igstId}`);
  check('invoice shows new address', (await text('#invoice')).includes('Bihta, Patna, Bihar'));

  // Reports
  await nav('/reports.html');
  await wait(300);
  check('report bills = this month', (await text('#billCount')) === String(startMonth + 3), await text('#billCount'));
  const reportTotal = await text('#totalSales');
  await nav('/');
  check('report total = dashboard this month', (await text('#monthSales')) === reportTotal, reportTotal);
  await nav('/reports.html');
  await wait(300);
  check('top products listed', (await ev(`document.querySelectorAll('#topProducts tr').length`)) >= 3);
  await click('#rangeForm button');
  await wait(300);
  await click('#rangeForm button');
  await wait(300);
  await countDownloads();
  await click('#downloadCsv');
  const csvFile = await downloaded(/^sales-\d{4}-\d{2}-01-to-\d{4}-\d{2}-\d{2}\.csv$/);
  await wait(500);
  check('one click, one download (after showing the report twice)', (await ev('window.downloadsStarted')) === 1, String(await ev('window.downloadsStarted')));
  check('CSV downloaded with this month', !!csvFile && fs.readFileSync(csvFile, 'utf8').trim().split('\r\n').length === startMonth + 3 + 1);
  await shot('reports');
  await set('#from', '2000-01-01');
  await set('#to', '2000-01-31');
  await click('#rangeForm button');
  await wait(300);
  check('empty range shows zero', (await text('#billCount')) === '0' && (await text('#dailyRows')).includes('No bills'));
  await set('#from', '2026-12-31');
  await set('#to', '2026-01-01');
  await click('#rangeForm button');
  await wait(300);
  check('wrong range shows error', (await text('#message')).startsWith('The start date'));

  // Installable app
  await nav('/');
  await wait(800);
  check('service worker active', (await ev(`Promise.race([navigator.serviceWorker.ready.then(() => 'yes'), new Promise((r) => setTimeout(() => r('no'), 10000))])`)) === 'yes');
  check('service worker covers the app folder', (await ev(`navigator.serviceWorker.ready.then((r) => r.scope)`)) === `${base}/`);
  check('manifest uses the app folder', await ev(`fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.json()).then((m) => new URL(m.start_url, document.querySelector('link[rel=manifest]').href).pathname === '/retail-billing-app/index.html')`));
  check('manifest linked', await ev(`fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.ok)`));

  // Phone width
  await setSize(390, 844);
  const phonePages = {
    dashboard: '/', billing: '/billing.html', products: '/products.html', history: '/history.html',
    invoice: '/invoice.html?id=1', reports: '/reports.html', settings: '/settings.html', 'invoice-igst': `/invoice.html?id=${igstId}`,
  };
  for (const [name, page] of Object.entries(phonePages)) {
    await nav(page);
    const [scroll, client] = await ev('[document.documentElement.scrollWidth, document.documentElement.clientWidth]');
    check(`no sideways scroll at phone width ${page}`, scroll <= client, `${scroll}/${client}`);
    const clipped = await ev(`[...document.querySelectorAll('.invoice .table-wrap')].some((e) => e.scrollWidth > e.clientWidth)`);
    check(`invoice table fits ${page}`, !clipped);
    await shot(`phone-${name}`);
  }

  // ---- Change folder, then connect the same folder again: the data is still there ----
  await setSize(1280);
  await nav('/settings.html');
  {
    const loaded = new Promise((r) => { onLoad = r; });
    await click('#changeFolder');
    await loaded;
    await wait(800);
  }
  check('change folder asks for a folder again', (await connectWait('Connect your data folder')) === 'Connect your data folder');
  await connectClick('Connect folder');
  await settle();
  check('same folder again: data appears without starting over', (await connectShown()) === '' && (await ev(`document.getElementById('shopName').value`)) === 'Sample Retail Store');
  await nav('/history.html');
  check('same folder again: all bills there', (await ev(`document.querySelectorAll('#billRows tr').length`)) === igstId);

  // ---- A browser that can't use folders ----
  const { identifier } = (await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `localStorage.removeItem('rb-test-folder'); delete Window.prototype.showDirectoryPicker; delete window.showDirectoryPicker;`,
  })).result;
  {
    const loaded = new Promise((r) => { onLoad = r; });
    await send('Page.navigate', { url: base + '/index.html' });
    await loaded;
    await wait(800);
  }
  check('other browsers are asked to use Chrome or Edge', (await connectWait('Please use Chrome or Edge')) === 'Please use Chrome or Edge', await connectShown());
  await shot('connect-unsupported');
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier });

  check('no JavaScript errors', errors.length === 0, errors.join(' | '));
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  ws.close();
  chrome.kill();
  server?.kill();
  process.exitCode = failed ? 1 : 0;
})().catch((e) => {
  console.error(e);
  chrome?.kill();
  server?.kill();
  process.exit(1);
});

