// The pages ask for data with the same addresses as before (GET /api/products, ...).
// There is no server any more: this file finds the function for an address and runs
// it on the database in the data folder.
import { addBill, getBill, listBills } from './bills.js';
import { dashboard } from './dashboard.js';
import { dataError } from './database.js';
import { addProduct, deleteProduct, listProducts, updateProduct } from './products.js';
import { salesCsv, salesReport } from './reports.js';
import {
  backupFile, getSettings, restoreBackup, saveInvoiceFiles, saveSettings,
} from './settings.js';

const ROUTES = [
  ['GET', '/api/products', listProducts],
  ['POST', '/api/products', addProduct],
  ['PUT', '/api/products/:id', updateProduct],
  ['DELETE', '/api/products/:id', deleteProduct],
  ['GET', '/api/bills', listBills],
  ['GET', '/api/bills/:id', getBill],
  ['POST', '/api/bills', addBill],
  ['GET', '/api/dashboard', dashboard],
  ['GET', '/api/reports/sales', salesReport],
  ['GET', '/api/reports/sales.csv', salesCsv],
  ['GET', '/api/settings', getSettings],
  ['PUT', '/api/settings', saveSettings],
  ['GET', '/api/settings/backup', backupFile],
  ['POST', '/api/settings/restore', restoreBackup],
  ['POST', '/api/settings/invoice-files', saveInvoiceFiles],
];

// Matches "/api/products/5" against "/api/products/:id" and returns { id: '5' }.
function matchPath(pattern, path) {
  const want = pattern.split('/');
  const got = path.split('/');
  if (want.length !== got.length) return null;
  const params = {};
  for (let i = 0; i < want.length; i++) {
    if (want[i].startsWith(':')) params[want[i].slice(1)] = decodeURIComponent(got[i]);
    else if (want[i] !== got[i]) return null;
  }
  return params;
}

export function createRouter(store) {
  return async function request(method, address, body) {
    const url = new URL(address, 'http://app');
    for (const [routeMethod, pattern, handler] of ROUTES) {
      const params = routeMethod === method && matchPath(pattern, url.pathname);
      if (!params) continue;
      return store.run(
        (context) => handler({ ...context, params, query: url.searchParams, body: body ?? {} }),
        { change: method !== 'GET' }
      );
    }
    throw dataError('Not found', 404);
  };
}
