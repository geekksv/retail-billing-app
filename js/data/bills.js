// Bills: list, open one, and save a new one.
import { calculateBill } from '../calc.js';
import { localDateTime } from '../format.js';
import { invoiceFile } from '../invoice-template.js';
import { dataError } from './database.js';

const PAYMENT_MODES = ['Cash', 'UPI', 'Card'];

// Turns the items sent by the page into full items using database values,
// so the price and GST can't be changed from the page.
function loadItems(q, requestedItems) {
  return requestedItems.map(({ product_id, quantity } = {}) => {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw dataError('Quantity must be a whole number above 0');
    }
    const product = q.get('SELECT * FROM products WHERE id = ? AND is_active = 1', product_id ?? null);
    if (!product) throw dataError('A product on this bill no longer exists');

    return {
      product_id: product.id,
      name: product.name,
      price: product.price,
      gst_percent: product.gst_percent,
      quantity,
    };
  });
}

// Saves the bill, its items and the stock change together.
function saveBill(q, details, items, totals) {
  q.exec('BEGIN');
  try {
    const { nextId } = q.get('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM bills');
    const invoiceNo = `INV-${String(nextId).padStart(4, '0')}`;

    const { lastInsertRowid: billId } = q.run(
      `INSERT INTO bills
         (invoice_no, created_at, customer_name, customer_phone, payment_mode, discount_percent,
          is_interstate, subtotal, discount_amount, cgst, sgst, igst, grand_total)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      invoiceNo,
      details.createdAt,
      details.customerName,
      details.customerPhone,
      details.paymentMode,
      details.discountPercent,
      details.isInterstate ? 1 : 0,
      totals.subtotal,
      totals.discount_amount,
      totals.cgst,
      totals.sgst,
      totals.igst,
      totals.grand_total
    );

    for (const item of items) {
      const { changes } = q.run(
        'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?',
        item.quantity,
        item.product_id,
        item.quantity
      );
      if (changes === 0) throw dataError(`Not enough stock for ${item.name}`);

      q.run(
        `INSERT INTO bill_items
           (bill_id, product_id, product_name, price, gst_percent, quantity, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        billId,
        item.product_id,
        item.name,
        item.price,
        item.gst_percent,
        item.quantity,
        item.price * item.quantity
      );
    }

    q.exec('COMMIT');
    return { id: billId, invoice_no: invoiceNo };
  } catch (error) {
    q.exec('ROLLBACK');
    throw error;
  }
}

// One bill with its items, or nothing if there is no such bill.
export function findBill(q, id) {
  const bill = q.get('SELECT * FROM bills WHERE id = ?', id);
  if (!bill) return undefined;
  const items = q.all('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id', bill.id);
  return { ...bill, items };
}

// The invoice files (invoices/INV-0001.html, ...) of every bill whose file name is
// not in the existing set, ready to be written into the data folder.
export function invoiceFilesToWrite(q, existing) {
  const shop = q.get('SELECT * FROM settings WHERE id = 1');
  return q.all('SELECT id, invoice_no FROM bills ORDER BY id')
    .filter((bill) => !existing.has(`${bill.invoice_no}.html`))
    .map((bill) => ({ path: `invoices/${bill.invoice_no}.html`, content: invoiceFile(findBill(q, bill.id), shop) }));
}

// GET /api/bills?date=2026-11-02&search=INV-0001
export function listBills({ q, query }) {
  const search = `%${query.get('search') ?? ''}%`;
  const date = query.get('date') || null;
  return q.all(
    `SELECT * FROM bills
     WHERE (invoice_no LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)
       AND (? IS NULL OR date(created_at) = ?)
     ORDER BY id DESC`,
    search,
    search,
    search,
    date,
    date
  );
}

// GET /api/bills/5
export function getBill({ q, params }) {
  const bill = findBill(q, params.id);
  if (!bill) throw dataError('Bill not found', 404);
  return bill;
}

// POST /api/bills
export function addBill({ q, now, body }) {
  const { items: requestedItems, payment_mode: paymentMode } = body;
  const discountPercent = body.discount_percent ?? 0;
  const customerName = String(body.customer_name ?? '').trim();
  const customerPhone = String(body.customer_phone ?? '').trim();
  const isInterstate = body.is_interstate === true;

  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw dataError('Add at least one product to the bill');
  }
  if (!PAYMENT_MODES.includes(paymentMode)) throw dataError('Choose a payment mode');
  if (typeof discountPercent !== 'number' || discountPercent < 0 || discountPercent > 100) {
    throw dataError('Discount must be between 0 and 100');
  }
  if (customerPhone && !/^[0-9]{10}$/.test(customerPhone)) {
    throw dataError('Phone number must be 10 digits');
  }

  const items = loadItems(q, requestedItems);
  const totals = calculateBill(items, discountPercent, isInterstate);
  const saved = saveBill(
    q,
    { createdAt: localDateTime(now), customerName, customerPhone, paymentMode, discountPercent, isInterstate },
    items,
    totals
  );

  return saved;
}
