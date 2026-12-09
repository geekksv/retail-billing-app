-- All money columns are stored as whole paise (Rs 10.50 is stored as 1050).

CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  category        TEXT    NOT NULL DEFAULT '',
  price           INTEGER NOT NULL CHECK (price >= 0),
  gst_percent     REAL    NOT NULL DEFAULT 0,
  stock           INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  low_stock_limit INTEGER NOT NULL DEFAULT 5,
  is_active       INTEGER NOT NULL DEFAULT 1   -- 0 means deleted
);

CREATE TABLE IF NOT EXISTS bills (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  invoice_no       TEXT    NOT NULL UNIQUE,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now', 'localtime')),
  customer_name    TEXT    NOT NULL DEFAULT '',
  customer_phone   TEXT    NOT NULL DEFAULT '',
  payment_mode     TEXT    NOT NULL,
  discount_percent REAL    NOT NULL DEFAULT 0,
  is_interstate    INTEGER NOT NULL DEFAULT 0,  -- 1 means IGST instead of CGST + SGST
  subtotal         INTEGER NOT NULL,
  discount_amount  INTEGER NOT NULL,
  cgst             INTEGER NOT NULL,
  sgst             INTEGER NOT NULL,
  igst             INTEGER NOT NULL DEFAULT 0,
  grand_total      INTEGER NOT NULL
);

-- Name, price and GST are copied here so old invoices never change
-- when a product is edited later.
CREATE TABLE IF NOT EXISTS bill_items (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id      INTEGER NOT NULL REFERENCES bills (id),
  product_id   INTEGER NOT NULL REFERENCES products (id),
  product_name TEXT    NOT NULL,
  price        INTEGER NOT NULL,
  gst_percent  REAL    NOT NULL,
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  line_total   INTEGER NOT NULL   -- price x quantity, before discount and GST
);

-- Holds a single row with the shop details printed on invoices.
CREATE TABLE IF NOT EXISTS settings (
  id        INTEGER PRIMARY KEY CHECK (id = 1),
  shop_name TEXT NOT NULL,
  address   TEXT NOT NULL,
  phone     TEXT NOT NULL,
  gstin     TEXT NOT NULL
);
