# Retail Billing App

IIT Patna Capstone-I project, Group 20. A web app for a small shop to manage products, make GST bills, print invoices, see sales reports and keep backups.

## Features
- **Dashboard:** today's sales, all-time sales, low-stock products, recent bills
- **New Bill:** product search, quantity, discount, payment mode, CGST/SGST or IGST, live totals
- **Products:** add, edit, delete, search; low-stock highlight
- **Sales History:** search bills, filter by date, reopen and reprint
- **Invoice:** printable tax invoice, or save as PDF
- **Reports:** sales between two dates, day-by-day, top products, payment modes, CSV download
- **Settings:** shop details for the invoice, backup download, restore from backup
- **Installable:** can be installed from the browser like an app (Chrome / Edge: install icon in the address bar)

## Tech stack
- **Frontend:** HTML, CSS, JavaScript
- **Backend:** Node.js, Express
- **Database:** SQLite (built into Node.js)

## How to run

1. Install **Node.js 24 LTS** from https://nodejs.org (older versions will not work).
   Check it with `node --version`. It should print v24 or higher.
2. Unzip the project and open the `RetailBillingApp` folder.
3. Open a terminal in that folder.
   On Windows: click the folder's address bar, type `cmd` and press Enter.
4. Install the packages (only the first time):
   ```
   npm install
   ```
5. Start the app:
   ```
   npm start
   ```
6. Open http://localhost:3000 in your browser.
   Keep the terminal open while using the app. Press `Ctrl + C` in it to stop.

The database file `db/billing.db` and sample products are created on the first run.

### If something goes wrong
- **"running scripts is disabled" in PowerShell:** use Command Prompt (`cmd`) instead, as in step 3.
- **"EADDRINUSE" / port already in use:** the app is already running in another terminal. Close it, or run on another port:
  `set PORT=3001` and then `npm start` (Command Prompt), then open http://localhost:3001
- **Start again with fresh sample data:** stop the app, delete `db/billing.db`, and run `npm start`.
- **Old database from the mid-sem version:** it is upgraded automatically on start (IGST columns are added).

## Who works on which files
| Member | Part | Files |
|---|---|---|
| Keshav Kumar | Backend | `backend/server.js`, `backend/routes/*` (products, bills, dashboard, reports, settings) |
| Deepak Kumar | New Bill screen, Settings page | `frontend/billing.html`, `frontend/js/billing.js`, `frontend/js/calc.js`, `frontend/settings.html`, `frontend/js/settings.js` |
| Gautam Kumar | Products, Dashboard, Reports page, design, installable app | `frontend/products.html`, `frontend/js/products.js`, `frontend/index.html`, `frontend/js/dashboard.js`, `frontend/reports.html`, `frontend/js/reports.js`, `frontend/css/style.css`, `frontend/manifest.json`, `frontend/sw.js` |
| Gyanshu Kumar | Sales History, Invoice, testing | `frontend/history.html`, `frontend/js/history.js`, `frontend/invoice.html`, `frontend/js/invoice.js` |
| Harsh Kumar | Database, backup and restore | `db/schema.sql`, `db/seed.sql`, `backend/db.js`, `backend/backup.js` |

Shared helpers used by every page are in `frontend/js/api.js`.

## API
| Method | URL | Purpose |
|---|---|---|
| GET | `/api/products?search=` | List and search products |
| POST / PUT / DELETE | `/api/products`, `/api/products/:id` | Add, edit, delete (hide) a product |
| GET | `/api/bills?search=&date=` | List bills |
| GET | `/api/bills/:id` | One bill with its items |
| POST | `/api/bills` | Save a bill |
| GET | `/api/dashboard` | Dashboard numbers |
| GET | `/api/reports/sales?from=&to=` | Sales report |
| GET | `/api/reports/sales.csv?from=&to=` | Sales report as a CSV file |
| GET / PUT | `/api/settings` | Read / save shop details |
| GET | `/api/settings/backup` | Download a backup file |
| POST | `/api/settings/restore` | Restore from a backup file |

## Folders
- `frontend/`: web pages, styles, browser JavaScript, app icon and service worker
- `backend/`: Express server, API routes, database and backup code
- `db/`: table definitions and sample data (the database file is created here)

`frontend/js/calc.js` holds the billing formula. The browser and the server both use it, so the live total always matches the saved bill.
