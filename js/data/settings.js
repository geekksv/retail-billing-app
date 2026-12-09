// Shop details, backup, restore and the invoice files.
import { exportData, importData } from './backup.js';
import { findBill, invoiceFileFor } from './bills.js';
import { dataError } from './database.js';
import { localDate } from '../format.js';

// Checks the shop details form and returns clean settings, or throws a message for the user.
function readSettings(body) {
  const settings = {
    shop_name: String(body.shop_name ?? '').trim(),
    address: String(body.address ?? '').trim(),
    phone: String(body.phone ?? '').trim(),
    gstin: String(body.gstin ?? '').trim().toUpperCase(),
  };

  if (!settings.shop_name) throw dataError('Shop name is required');
  if (settings.shop_name.length > 80) throw dataError('Shop name is too long');
  if (settings.address.length > 200) throw dataError('Address is too long');
  if (settings.phone.length > 30) throw dataError('Phone number is too long');
  if (settings.gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(settings.gstin)) {
    throw dataError('GSTIN must be 15 letters and digits, starting with the 2-digit state code');
  }
  return settings;
}

// GET /api/settings
export function getSettings({ q }) {
  return q.get('SELECT * FROM settings WHERE id = 1');
}

// PUT /api/settings
export function saveSettings({ q, body }) {
  const settings = readSettings(body);
  q.run(
    'UPDATE settings SET shop_name = ?, address = ?, phone = ?, gstin = ? WHERE id = 1',
    settings.shop_name,
    settings.address,
    settings.phone,
    settings.gstin
  );
  return { ok: true };
}

// GET /api/settings/backup  (gives a file to download)
export function backupFile({ q, now }) {
  return {
    filename: `retail-billing-backup-${localDate(now)}.json`,
    type: 'application/json',
    content: JSON.stringify(exportData(q, now), null, 2),
  };
}

// POST /api/settings/restore
export function restoreBackup({ q, body }) {
  return { ok: true, counts: importData(q, body) };
}

// POST /api/settings/invoice-files
// Writes the invoice file of every bill into the invoices folder again,
// for example after a restore or after the shop details were changed.
export function saveInvoiceFiles({ q, files }) {
  const bills = q.all('SELECT id FROM bills ORDER BY id');
  for (const { id } of bills) files.push(invoiceFileFor(q, findBill(q, id)));
  return { ok: true, count: bills.length };
}
