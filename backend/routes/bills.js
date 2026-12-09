const express = require('express');
const db = require('../db');
const { calculateBill } = require('../../frontend/js/calc');

const router = express.Router();

const PAYMENT_MODES = ['Cash', 'UPI', 'Card'];

// An error whose message is safe to show to the user.
function billError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

// Turns the items sent by the browser into full items using database values,
// so the price and GST can't be changed from the browser.
function loadItems(requestedItems) {
  const findProduct = db.prepare('SELECT * FROM products WHERE id = ? AND is_active = 1');

  return requestedItems.map(({ product_id, quantity }) => {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw billError('Quantity must be a whole number above 0');
    }
    const product = findProduct.get(product_id);
    if (!product) throw billError('A product on this bill no longer exists');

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
function saveBill(details, items, totals) {
  const reduceStock = db.prepare(
    'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
  );
  const insertItem = db.prepare(
    `INSERT INTO bill_items
       (bill_id, product_id, product_name, price, gst_percent, quantity, line_total)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  db.exec('BEGIN');
  try {
    const { nextId } = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS nextId FROM bills').get();
    const invoiceNo = `INV-${String(nextId).padStart(4, '0')}`;

    const { lastInsertRowid: billId } = db
      .prepare(
        `INSERT INTO bills
           (invoice_no, customer_name, customer_phone, payment_mode, discount_percent,
            is_interstate, subtotal, discount_amount, cgst, sgst, igst, grand_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoiceNo,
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
      const { changes } = reduceStock.run(item.quantity, item.product_id, item.quantity);
      if (changes === 0) throw billError(`Not enough stock for ${item.name}`);

      insertItem.run(
        billId,
        item.product_id,
        item.name,
        item.price,
        item.gst_percent,
        item.quantity,
        item.price * item.quantity
      );
    }

    db.exec('COMMIT');
    return { id: billId, invoice_no: invoiceNo };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// GET /api/bills?date=2026-11-02&search=INV-0001
router.get('/', (req, res) => {
  const search = `%${req.query.search ?? ''}%`;
  const date = req.query.date || null;

  const bills = db
    .prepare(
      `SELECT * FROM bills
       WHERE (invoice_no LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)
         AND (? IS NULL OR date(created_at) = ?)
       ORDER BY id DESC`
    )
    .all(search, search, search, date, date);
  res.json(bills);
});

// GET /api/bills/5
router.get('/:id', (req, res) => {
  const bill = db.prepare('SELECT * FROM bills WHERE id = ?').get(req.params.id);
  if (!bill) return res.status(404).json({ error: 'Bill not found' });

  const items = db.prepare('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id').all(bill.id);
  res.json({ ...bill, items });
});

// POST /api/bills
router.post('/', (req, res) => {
  const { items: requestedItems, payment_mode: paymentMode } = req.body;
  const discountPercent = req.body.discount_percent ?? 0;
  const customerName = String(req.body.customer_name ?? '').trim();
  const customerPhone = String(req.body.customer_phone ?? '').trim();
  const isInterstate = req.body.is_interstate === true;

  if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
    throw billError('Add at least one product to the bill');
  }
  if (!PAYMENT_MODES.includes(paymentMode)) throw billError('Choose a payment mode');
  if (typeof discountPercent !== 'number' || discountPercent < 0 || discountPercent > 100) {
    throw billError('Discount must be between 0 and 100');
  }
  if (customerPhone && !/^[0-9]{10}$/.test(customerPhone)) {
    throw billError('Phone number must be 10 digits');
  }

  const items = loadItems(requestedItems);
  const totals = calculateBill(items, discountPercent, isInterstate);
  const saved = saveBill(
    { customerName, customerPhone, paymentMode, discountPercent, isInterstate },
    items,
    totals
  );

  res.status(201).json(saved);
});

module.exports = router;
