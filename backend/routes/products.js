const express = require('express');
const db = require('../db');

const router = express.Router();

// Checks the form data. Returns { error } if something is wrong, otherwise { product }.
function readProduct(body) {
  const name = String(body.name ?? '').trim();
  const category = String(body.category ?? '').trim();
  const { price, gst_percent, stock, low_stock_limit } = body;

  if (!name) return { error: 'Product name is required' };
  if (!Number.isInteger(price) || price < 0) return { error: 'Enter a valid price' };
  if (typeof gst_percent !== 'number' || gst_percent < 0 || gst_percent > 100) {
    return { error: 'GST must be between 0 and 100' };
  }
  if (!Number.isInteger(stock) || stock < 0) return { error: 'Stock must be a whole number' };
  if (!Number.isInteger(low_stock_limit) || low_stock_limit < 0) {
    return { error: 'Low-stock limit must be a whole number' };
  }

  return { product: { name, category, price, gst_percent, stock, low_stock_limit } };
}

// GET /api/products?search=milk
router.get('/', (req, res) => {
  const search = `%${req.query.search ?? ''}%`;
  const products = db
    .prepare(
      `SELECT * FROM products
       WHERE is_active = 1 AND (name LIKE ? OR category LIKE ?)
       ORDER BY name`
    )
    .all(search, search);
  res.json(products);
});

// POST /api/products
router.post('/', (req, res) => {
  const { error, product } = readProduct(req.body);
  if (error) return res.status(400).json({ error });

  const result = db
    .prepare(
      `INSERT INTO products (name, category, price, gst_percent, stock, low_stock_limit)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      product.name,
      product.category,
      product.price,
      product.gst_percent,
      product.stock,
      product.low_stock_limit
    );
  res.status(201).json({ id: result.lastInsertRowid });
});

// PUT /api/products/5
router.put('/:id', (req, res) => {
  const { error, product } = readProduct(req.body);
  if (error) return res.status(400).json({ error });

  const result = db
    .prepare(
      `UPDATE products
       SET name = ?, category = ?, price = ?, gst_percent = ?, stock = ?, low_stock_limit = ?
       WHERE id = ? AND is_active = 1`
    )
    .run(
      product.name,
      product.category,
      product.price,
      product.gst_percent,
      product.stock,
      product.low_stock_limit,
      req.params.id
    );
  if (result.changes === 0) return res.status(404).json({ error: 'Product not found' });
  res.json({ ok: true });
});

// DELETE /api/products/5
// Only hides the product, because past bills still point to it.
router.delete('/:id', (req, res) => {
  const result = db
    .prepare('UPDATE products SET is_active = 0 WHERE id = ? AND is_active = 1')
    .run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Product not found' });
  res.json({ ok: true });
});

module.exports = router;
