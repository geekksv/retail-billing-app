const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/dashboard
router.get('/', (req, res) => {
  const today = db
    .prepare(
      `SELECT COUNT(*) AS bill_count, COALESCE(SUM(grand_total), 0) AS sales_total
       FROM bills
       WHERE date(created_at) = date('now', 'localtime')`
    )
    .get();

  const allTime = db
    .prepare('SELECT COUNT(*) AS bill_count, COALESCE(SUM(grand_total), 0) AS sales_total FROM bills')
    .get();

  const lowStock = db
    .prepare(
      `SELECT * FROM products
       WHERE is_active = 1 AND stock <= low_stock_limit
       ORDER BY stock`
    )
    .all();

  const recentBills = db.prepare('SELECT * FROM bills ORDER BY id DESC LIMIT 5').all();

  res.json({ today, all_time: allTime, low_stock: lowStock, recent_bills: recentBills });
});

module.exports = router;
