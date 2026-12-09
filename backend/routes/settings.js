const express = require('express');
const db = require('../db');
const { exportData, importData } = require('../backup');

const router = express.Router();

// Checks the shop details form. Returns { error } or { settings }.
function readSettings(body) {
  const settings = {
    shop_name: String(body.shop_name ?? '').trim(),
    address: String(body.address ?? '').trim(),
    phone: String(body.phone ?? '').trim(),
    gstin: String(body.gstin ?? '').trim().toUpperCase(),
  };

  if (!settings.shop_name) return { error: 'Shop name is required' };
  if (settings.shop_name.length > 80) return { error: 'Shop name is too long' };
  if (settings.address.length > 200) return { error: 'Address is too long' };
  if (settings.phone.length > 30) return { error: 'Phone number is too long' };
  if (settings.gstin && !/^[0-9]{2}[A-Z0-9]{13}$/.test(settings.gstin)) {
    return { error: 'GSTIN must be 15 letters and digits, starting with the 2-digit state code' };
  }
  return { settings };
}

// GET /api/settings
router.get('/', (req, res) => {
  res.json(db.prepare('SELECT * FROM settings WHERE id = 1').get());
});

// PUT /api/settings
router.put('/', (req, res) => {
  const { error, settings } = readSettings(req.body);
  if (error) return res.status(400).json({ error });

  db.prepare('UPDATE settings SET shop_name = ?, address = ?, phone = ?, gstin = ? WHERE id = 1').run(
    settings.shop_name,
    settings.address,
    settings.phone,
    settings.gstin
  );
  res.json({ ok: true });
});

// GET /api/settings/backup  (downloads a .json file)
router.get('/backup', (req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  res.attachment(`retail-billing-backup-${date}.json`);
  res.send(JSON.stringify(exportData(), null, 2));
});

// POST /api/settings/restore
router.post('/restore', (req, res) => {
  const counts = importData(req.body);
  res.json({ ok: true, counts });
});

module.exports = router;
