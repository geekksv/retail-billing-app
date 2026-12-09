const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dbFolder = path.join(__dirname, '..', 'db');

const db = new DatabaseSync(path.join(dbFolder, 'billing.db'));
db.exec('PRAGMA foreign_keys = ON');

// Create the tables if they don't exist yet.
db.exec(fs.readFileSync(path.join(dbFolder, 'schema.sql'), 'utf8'));

// Databases made before IGST was added don't have the new columns, so add them.
const billColumns = db.prepare('PRAGMA table_info(bills)').all().map((column) => column.name);
if (!billColumns.includes('igst')) {
  db.exec('ALTER TABLE bills ADD COLUMN is_interstate INTEGER NOT NULL DEFAULT 0');
  db.exec('ALTER TABLE bills ADD COLUMN igst INTEGER NOT NULL DEFAULT 0');
}

// Load the sample data on the very first run only.
const { count } = db.prepare('SELECT COUNT(*) AS count FROM settings').get();
if (count === 0) {
  db.exec(fs.readFileSync(path.join(dbFolder, 'seed.sql'), 'utf8'));
}

module.exports = db;
