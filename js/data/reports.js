// Sales report between two dates, and the same report as a CSV file.
import { dataError } from './database.js';

const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

// Reads ?from=2026-11-01&to=2026-11-30
function readRange(query) {
  const from = query.get('from') ?? '';
  const to = query.get('to') ?? '';
  if (!DATE_FORMAT.test(from) || !DATE_FORMAT.test(to)) throw dataError('Choose a start and end date');
  if (from > to) throw dataError('The start date must be before the end date');
  return { from, to };
}

const IN_RANGE = 'date(created_at) BETWEEN ? AND ?';

// GET /api/reports/sales?from=...&to=...
export function salesReport({ q, query }) {
  const { from, to } = readRange(query);

  const totals = q.get(
    `SELECT COUNT(*) AS bill_count,
            COALESCE(SUM(subtotal), 0) AS subtotal,
            COALESCE(SUM(discount_amount), 0) AS discount_amount,
            COALESCE(SUM(cgst), 0) AS cgst,
            COALESCE(SUM(sgst), 0) AS sgst,
            COALESCE(SUM(igst), 0) AS igst,
            COALESCE(SUM(grand_total), 0) AS grand_total
     FROM bills WHERE ${IN_RANGE}`,
    from,
    to
  );

  const daily = q.all(
    `SELECT date(created_at) AS day, COUNT(*) AS bill_count,
            SUM(cgst + sgst + igst) AS gst, SUM(grand_total) AS grand_total
     FROM bills WHERE ${IN_RANGE}
     GROUP BY day ORDER BY day`,
    from,
    to
  );

  const paymentModes = q.all(
    `SELECT payment_mode, COUNT(*) AS bill_count, SUM(grand_total) AS grand_total
     FROM bills WHERE ${IN_RANGE}
     GROUP BY payment_mode ORDER BY grand_total DESC`,
    from,
    to
  );

  const topProducts = q.all(
    `SELECT bill_items.product_name, SUM(bill_items.quantity) AS quantity,
            SUM(bill_items.line_total) AS amount
     FROM bill_items JOIN bills ON bills.id = bill_items.bill_id
     WHERE date(bills.created_at) BETWEEN ? AND ?
     GROUP BY bill_items.product_name
     ORDER BY quantity DESC, amount DESC
     LIMIT 5`,
    from,
    to
  );

  return { from, to, totals, daily, payment_modes: paymentModes, top_products: topProducts };
}

// Puts one value in a CSV cell. Text starting with = + - @ is made safe so
// Excel does not run it as a formula.
export function csvCell(value) {
  let text = String(value);
  if (/^[=+\-@]/.test(text)) text = `'${text}`;
  return /[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

const rupees = (paise) => (paise / 100).toFixed(2);

// GET /api/reports/sales.csv?from=...&to=...  (gives a file to download)
export function salesCsv({ q, query }) {
  const { from, to } = readRange(query);
  const bills = q.all(`SELECT * FROM bills WHERE ${IN_RANGE} ORDER BY id`, from, to);

  const header = ['Invoice', 'Date', 'Customer', 'Phone', 'Payment', 'Subtotal', 'Discount', 'CGST', 'SGST', 'IGST', 'Total'];
  const rows = bills.map((bill) => [
    bill.invoice_no,
    bill.created_at,
    bill.customer_name,
    bill.customer_phone,
    bill.payment_mode,
    rupees(bill.subtotal),
    rupees(bill.discount_amount),
    rupees(bill.cgst),
    rupees(bill.sgst),
    rupees(bill.igst),
    rupees(bill.grand_total),
  ]);

  const csv = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
  return {
    filename: `sales-${from}-to-${to}.csv`,
    type: 'text/csv',
    // The BOM at the start lets Excel show the ₹ sign and names correctly.
    content: '﻿' + csv + '\r\n',
  };
}
