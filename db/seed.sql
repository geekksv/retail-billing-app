-- Sample data, loaded only the first time the database is created.
-- Prices are in paise, so 5500 means Rs 55.00.

INSERT INTO settings (id, shop_name, address, phone, gstin) VALUES
  (1, 'Sample Retail Store', 'Patna, Bihar', '+91 00000 00000', '22AAAAA0000A1Z5');

INSERT INTO products (name, category, price, gst_percent, stock, low_stock_limit) VALUES
  ('Toned Milk 1L',          'Dairy',     5800,  0, 40, 10),
  ('Butter 100g',            'Dairy',     5600,  5, 25,  5),
  ('Basmati Rice 1kg',       'Grocery',  12000,  5, 30,  5),
  ('Wheat Flour 5kg',        'Grocery',  26000,  5, 18,  5),
  ('Sugar 1kg',              'Grocery',   4800,  5, 50, 10),
  ('Sunflower Oil 1L',       'Grocery',  15500,  5,  4,  5),
  ('Potato Chips 50g',       'Snacks',    2000,  5, 60, 10),
  ('Chocolate Biscuits',     'Snacks',    3000,  5,  3,  5),
  ('Bath Soap 100g',         'Personal',  4500, 18, 35,  5),
  ('Toothpaste 150g',        'Personal',  9900, 18, 20,  5),
  ('Shampoo 180ml',          'Personal', 18000, 18, 12,  5),
  ('Dishwash Liquid 500ml',  'Household', 11000, 18, 15,  5);
