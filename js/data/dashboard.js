// Numbers for the dashboard.
import { localDate } from '../format.js';

const CHART_DAYS = 14;

const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

// GET /api/dashboard
export function dashboard({ q, now }) {
  const today = localDate(now);
  const yesterday = localDate(addDays(now, -1));
  const monthStart = `${today.slice(0, 8)}01`;
  const chartStart = localDate(addDays(now, 1 - CHART_DAYS));

  // Bills, sales, GST and discount for the bills whose date is between two days.
  const totalsBetween = (from, to) => q.get(
    `SELECT COUNT(*) AS bill_count,
            COALESCE(SUM(grand_total), 0) AS sales_total,
            COALESCE(SUM(cgst + sgst + igst), 0) AS gst,
            COALESCE(SUM(discount_amount), 0) AS discount
     FROM bills WHERE date(created_at) BETWEEN ? AND ?`,
    from,
    to
  );

  const allTime = q.get(
    `SELECT COUNT(*) AS bill_count,
            COALESCE(SUM(grand_total), 0) AS sales_total,
            COALESCE(SUM(cgst + sgst + igst), 0) AS gst,
            MIN(created_at) AS first_bill
     FROM bills`
  );

  const itemsSold = q.get(
    `SELECT COALESCE(SUM(bill_items.quantity), 0) AS quantity
     FROM bill_items JOIN bills ON bills.id = bill_items.bill_id
     WHERE date(bills.created_at) BETWEEN ? AND ?`,
    monthStart,
    today
  ).quantity;

  const stock = q.get(
    `SELECT COUNT(*) AS product_count,
            COALESCE(SUM(price * stock), 0) AS stock_value,
            COALESCE(SUM(stock = 0), 0) AS out_of_stock
     FROM products WHERE is_active = 1`
  );

  // One row for each of the last 14 days, with 0 for days without bills.
  const salesByDay = new Map(
    q.all(
      `SELECT date(created_at) AS day, COUNT(*) AS bill_count, SUM(grand_total) AS sales_total
       FROM bills WHERE date(created_at) BETWEEN ? AND ?
       GROUP BY day`,
      chartStart,
      today
    ).map((row) => [row.day, row])
  );
  const lastDays = [];
  for (let back = CHART_DAYS - 1; back >= 0; back--) {
    const day = localDate(addDays(now, -back));
    lastDays.push(salesByDay.get(day) ?? { day, bill_count: 0, sales_total: 0 });
  }

  const topProducts = q.all(
    `SELECT bill_items.product_name, SUM(bill_items.quantity) AS quantity,
            SUM(bill_items.line_total) AS amount
     FROM bill_items JOIN bills ON bills.id = bill_items.bill_id
     WHERE date(bills.created_at) BETWEEN ? AND ?
     GROUP BY bill_items.product_name
     ORDER BY amount DESC, quantity DESC
     LIMIT 5`,
    monthStart,
    today
  );

  const paymentModes = q.all(
    `SELECT payment_mode, COUNT(*) AS bill_count, SUM(grand_total) AS sales_total
     FROM bills WHERE date(created_at) BETWEEN ? AND ?
     GROUP BY payment_mode ORDER BY sales_total DESC`,
    monthStart,
    today
  );

  const lowStock = q.all(
    `SELECT * FROM products
     WHERE is_active = 1 AND stock <= low_stock_limit
     ORDER BY stock`
  );

  const recentBills = q.all('SELECT * FROM bills ORDER BY id DESC LIMIT 5');

  return {
    today: totalsBetween(today, today),
    yesterday: totalsBetween(yesterday, yesterday),
    this_month: { ...totalsBetween(monthStart, today), items_sold: itemsSold, from: monthStart },
    all_time: allTime,
    stock,
    last_days: lastDays,
    top_products: topProducts,
    payment_modes: paymentModes,
    low_stock: lowStock,
    recent_bills: recentBills,
  };
}
