// Saves the whole database to a JSON object, and puts it back from one.
const db = require('./db');

const BACKUP_APP = 'retail-billing';
const BACKUP_VERSION = 1;

// Columns for each table, in the order they are inserted on restore.
// Tables are listed parent first, so foreign keys are always valid.
const TABLES = {
  settings: ['id', 'shop_name', 'address', 'phone', 'gstin'],
  products: ['id', 'name', 'category', 'price', 'gst_percent', 'stock', 'low_stock_limit', 'is_active'],
  bills: [
    'id', 'invoice_no', 'created_at', 'customer_name', 'customer_phone', 'payment_mode', 'discount_percent',
    'is_interstate', 'subtotal', 'discount_amount', 'cgst', 'sgst', 'igst', 'grand_total',
  ],
  bill_items: ['id', 'bill_id', 'product_id', 'product_name', 'price', 'gst_percent', 'quantity', 'line_total'],
};

function backupError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function exportData() {
  const data = { app: BACKUP_APP, version: BACKUP_VERSION, exported_at: new Date().toISOString() };
  for (const [table, columns] of Object.entries(TABLES)) {
    data[table] = db.prepare(`SELECT ${columns.join(', ')} FROM ${table} ORDER BY id`).all();
  }
  return data;
}

// Replaces all data with the backup. If anything is wrong, nothing changes.
function importData(data) {
  if (data?.app !== BACKUP_APP || data.version !== BACKUP_VERSION) {
    throw backupError('This is not a Retail Billing backup file');
  }
  for (const table of Object.keys(TABLES)) {
    if (!Array.isArray(data[table])) throw backupError(`The backup has no ${table} list`);
  }
  if (data.settings.length !== 1) throw backupError('The backup must have exactly one shop settings row');

  db.exec('BEGIN');
  try {
    // Children first, so no row is left pointing to a deleted parent.
    for (const table of Object.keys(TABLES).reverse()) db.exec(`DELETE FROM ${table}`);

    for (const [table, columns] of Object.entries(TABLES)) {
      const insert = db.prepare(
        `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
      );
      for (const row of data[table]) {
        const values = columns.map((column) => row?.[column]);
        if (values.some((value) => value === undefined || (value !== null && typeof value === 'object'))) {
          throw backupError(`A row in ${table} is missing some details`);
        }
        insert.run(...values);
      }
    }

    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    if (error.status) throw error;
    throw backupError(`The backup could not be restored: ${error.message}`);
  }

  return Object.fromEntries(Object.keys(TABLES).map((table) => [table, data[table].length]));
}

module.exports = { exportData, importData };
