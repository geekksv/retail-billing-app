// Opens the app in Chrome (headless), fills forms, clicks buttons and checks the pages.
// Needs Google Chrome installed in its default place.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const shots = process.env.SHOTS || path.join(__dirname, 'shots');
// Kept in the system temp folder: a long folder path breaks Chrome's cache on Windows.
const profile = process.env.PROFILE || path.join(require('node:os').tmpdir(), 'rb-test-chrome');
fs.rmSync(profile, { recursive: true, force: true }); // every run starts with a fresh browser
fs.mkdirSync(shots, { recursive: true });
const base = process.env.BASE || 'http://localhost:3100';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
const check = (label, ok, extra = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`); };

(async () => {
  const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', [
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

  const ev = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails));
    return r.result.result.value;
  };
  const nav = async (url) => {
    const loaded = new Promise((r) => { onLoad = r; });
    await send('Page.navigate', { url: base + url });
    await loaded;
    await wait(400);
  };
  const setSize = (width, height = 900) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 500 });
  const shot = async (name) => {
    const { result } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    fs.writeFileSync(`${shots}/${name}.png`, Buffer.from(result.data, 'base64'));
  };
  const set = (sel, value) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', {bubbles:true})); e.dispatchEvent(new Event('change', {bubbles:true})); })()`);
  const click = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).click()`);
  const text = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).textContent.trim()`);
  const enter = (sel) => ev(`document.querySelector(${JSON.stringify(sel)}).dispatchEvent(new KeyboardEvent('keydown', {key:'Enter', bubbles:true}))`);

  await setSize(1280);

  // Products page through the real form
  await nav('/products.html');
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
  check('Enter adds product', (await ev(`cart.length`)) === 1);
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
  check('remove updates cart', (await ev(`cart.length`)) === 1);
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
  await wait(500);
  check('goes to invoice', (await ev('location.pathname')) === '/invoice.html');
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
  await click('#saveBill');
  await wait(800);

  await nav('/history.html');
  check('history shows 2 bills', (await ev(`document.querySelectorAll('#billRows tr').length`)) === 2);
  await set('#search', 'Asha');
  await wait(300);
  check('history search', (await ev(`document.querySelectorAll('#billRows tr').length`)) === 1);
  await click('#clearFilters');
  await wait(300);
  await shot('history');

  await nav('/');
  check('dashboard bills today', (await text('#todayBills')) === '2'); check('all-time matches today', (await text('#allTimeSales')) === (await text('#todaySales')), await text('#allTimeSales'));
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
    await wait(500);
  }
  const invoiceText = await text('#invoice');
  check('IGST invoice shows IGST only', invoiceText.includes('IGST') && !invoiceText.includes('CGST') && invoiceText.includes('₹212.40'));
  await shot('invoice-igst');

  // Settings
  await nav('/settings.html');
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
  await shot('settings');

  // Backup through the page's link, then restore through the file box
  const backupHref = await ev(`document.querySelector('a[href="/api/settings/backup"]').href`);
  const backupFile = path.join(__dirname, 'ui-backup.json');
  fs.writeFileSync(backupFile, await (await fetch(backupHref)).text());
  await set('#shopName', 'Changed Name');
  await click('button[type=submit]');
  await wait(300);
  const { root } = await send('DOM.getDocument').then((r) => r.result);
  const { nodeId } = (await send('DOM.querySelector', { nodeId: root.nodeId, selector: '#restoreFile' })).result;
  await send('DOM.setFileInputFiles', { nodeId, files: [backupFile] });
  await wait(800);
  check('restore through page', (await text('#message')).startsWith('Backup restored: 13 products and 3 bills'), await text('#message'));
  check('shop name back after restore', (await ev(`document.getElementById('shopName').value`)) === 'Sample Retail Store');

  // New invoice header uses the saved details
  await nav('/invoice.html?id=3');
  check('invoice shows new address', (await text('#invoice')).includes('Bihta, Patna, Bihar'));

  // Reports
  await nav('/reports.html');
  await wait(300);
  check('report bills = 3', (await text('#billCount')) === '3', await text('#billCount'));
  const reportTotal = await text('#totalSales');
  await nav('/');
  check('report total = dashboard all-time', (await text('#allTimeSales')) === reportTotal, reportTotal);
  await nav('/reports.html');
  await wait(300);
  check('top products listed', (await ev(`document.querySelectorAll('#topProducts tr').length`)) >= 3);
  check('CSV link has dates', /sales\.csv\?from=\d{4}-\d{2}-01&to=/.test(await ev(`document.getElementById('downloadCsv').href`)));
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
  check('manifest linked', await ev(`fetch(document.querySelector('link[rel=manifest]').href).then((r) => r.ok)`));

  // Phone width
  await setSize(390, 844);
  for (const page of ['/', '/billing.html', '/products.html', '/history.html', '/invoice.html?id=1', '/reports.html', '/settings.html', '/invoice.html?id=3']) {
    await nav(page);
    const [scroll, client] = await ev('[document.documentElement.scrollWidth, document.documentElement.clientWidth]');
    check(`no sideways scroll at phone width ${page}`, scroll <= client, `${scroll}/${client}`);
    const clipped = await ev(`[...document.querySelectorAll('.invoice .table-wrap')].some((e) => e.scrollWidth > e.clientWidth)`);
    check(`invoice table fits ${page}`, !clipped);
    await shot('phone-' + (page.replace(/\W/g, '').replace('html', '').replace('id1', '').replace('id3', '-igst') || 'dashboard'));
  }

  check('no JavaScript errors', errors.length === 0, errors.join(' | '));
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  ws.close();
  chrome.kill();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });

