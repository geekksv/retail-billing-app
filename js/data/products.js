// Products: list, add, edit and delete.
import { dataError } from './database.js';

// Checks the form data and returns a clean product, or throws a message for the user.
function readProduct(body) {
  const name = String(body.name ?? '').trim();
  const category = String(body.category ?? '').trim();
  const { price, gst_percent, stock, low_stock_limit } = body;

  if (!name) throw dataError('Product name is required');
  if (!Number.isInteger(price) || price < 0) throw dataError('Enter a valid price');
  if (typeof gst_percent !== 'number' || gst_percent < 0 || gst_percent > 100) {
    throw dataError('GST must be between 0 and 100');
  }
  if (!Number.isInteger(stock) || stock < 0) throw dataError('Stock must be a whole number');
  if (!Number.isInteger(low_stock_limit) || low_stock_limit < 0) {
    throw dataError('Low-stock limit must be a whole number');
  }

  return { name, category, price, gst_percent, stock, low_stock_limit };
}

// GET /api/products?search=milk
export function listProducts({ q, query }) {
  const search = `%${query.get('search') ?? ''}%`;
  return q.all(
    `SELECT * FROM products
     WHERE is_active = 1 AND (name LIKE ? OR category LIKE ?)
     ORDER BY name`,
    search,
    search
  );
}

// POST /api/products
export function addProduct({ q, body }) {
  const product = readProduct(body);
  const result = q.run(
    `INSERT INTO products (name, category, price, gst_percent, stock, low_stock_limit)
     VALUES (?, ?, ?, ?, ?, ?)`,
    product.name,
    product.category,
    product.price,
    product.gst_percent,
    product.stock,
    product.low_stock_limit
  );
  return { id: result.lastInsertRowid };
}

// PUT /api/products/5
export function updateProduct({ q, params, body }) {
  const product = readProduct(body);
  const result = q.run(
    `UPDATE products
     SET name = ?, category = ?, price = ?, gst_percent = ?, stock = ?, low_stock_limit = ?
     WHERE id = ? AND is_active = 1`,
    product.name,
    product.category,
    product.price,
    product.gst_percent,
    product.stock,
    product.low_stock_limit,
    params.id
  );
  if (result.changes === 0) throw dataError('Product not found', 404);
  return { ok: true };
}

// DELETE /api/products/5
// Only hides the product, because past bills still point to it.
export function deleteProduct({ q, params }) {
  const result = q.run('UPDATE products SET is_active = 0 WHERE id = ? AND is_active = 1', params.id);
  if (result.changes === 0) throw dataError('Product not found', 404);
  return { ok: true };
}
