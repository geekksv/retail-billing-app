// Numbers for the dashboard.
import { localDate } from '../format.js';

// GET /api/dashboard
export function dashboard({ q, now }) {
  const today = q.get(
    `SELECT COUNT(*) AS bill_count, COALESCE(SUM(grand_total), 0) AS sales_total
     FROM bills
     WHERE date(created_at) = ?`,
    localDate(now)
  );

  const allTime = q.get('SELECT COUNT(*) AS bill_count, COALESCE(SUM(grand_total), 0) AS sales_total FROM bills');

  const lowStock = q.all(
    `SELECT * FROM products
     WHERE is_active = 1 AND stock <= low_stock_limit
     ORDER BY stock`
  );

  const recentBills = q.all('SELECT * FROM bills ORDER BY id DESC LIMIT 5');

  return { today, all_time: allTime, low_stock: lowStock, recent_bills: recentBills };
}
