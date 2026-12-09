# Retail Billing App

IIT Patna Capstone-I project, Group 20. A web app for a small shop to manage products, make GST bills,
print invoices, see sales reports and keep backups.

**Open the app:** https://geekksv.github.io/retail-billing-app/

The app runs fully in the browser. **All of the shop's data is kept in a folder on the shopkeeper's own
computer**, chosen the first time the app is opened. Nothing is uploaded, so no login is needed.

## Features
- **Data folder:** pick a folder once; products, bills and invoices are saved there. Open the app again
  (on the same computer) and the data is back.
- **Dashboard:** today's, this month's and all-time sales, average bill, GST collected, items sold,
  stock value, low stock, a chart of the last 14 days, top products, payment modes and recent bills
- **Sample shop:** try the app with 12 products and five weeks of sample sales ending today
- **New Bill:** product search, quantity, discount, payment mode, CGST/SGST or IGST, live totals
- **Products:** add, edit, delete, search; low-stock highlight
- **Sales History:** search bills, filter by date, reopen and reprint
- **Invoice:** printable tax invoice, or save as PDF. Every bill is also saved as an invoice file in the folder.
- **Reports:** sales between two dates, day-by-day, top products, payment modes, CSV download
- **Settings:** shop details for the invoice, data folder, backup download, restore from backup
- **Installable:** can be installed from the browser like an app, and opens without internet

## How to use
1. Open https://geekksv.github.io/retail-billing-app/ in **Google Chrome** or **Microsoft Edge** on a
   laptop or desktop. (Other browsers can't save to a folder on the computer.)
2. Click **Choose folder**. For a new shop, make a new empty folder, for example `Documents/Shop Data`.
   Chrome asks whether the site may edit files in it: click **Edit files** (or **Allow**).
3. Choose **Try the sample shop** to see the app with five weeks of sample sales, or
   **Start with an empty shop** for a real shop. (Use a separate folder for each.)
4. Next time, open the same address. If Chrome asks again, click **Open my data** and **Allow**.
   (Choose "Allow on every visit" to skip this.)

### What is in the data folder
```
Shop Data/
├─ billing.db            all products, bills and shop details (an SQLite database)
├─ invoices/             one file per bill (INV-0001.html, ...): open it in any browser to view or print
└─ backups/              a copy of billing.db from each of the last 7 days the app was used
```
To move the shop to another computer, copy this folder there and choose it in the app.
A folder inside Google Drive or OneDrive on the computer is also backed up online automatically.

## Tech stack
- **Pages:** HTML, CSS, JavaScript (ES modules), no framework
- **Database:** SQLite, running in the browser with [sql.js](https://github.com/sql-js/sql.js) (WebAssembly)
- **Data folder:** the browser's File System Access API
- **Hosting:** GitHub Pages (only the app's files; it never sees any shop data)

## Who works on which files
| Member | Part | Files |
|---|---|---|
| Keshav Kumar | Data layer, data folder, hosting | `js/data/*` (products, bills, dashboard, reports, settings, router), `js/data/database.js`, `js/folder.js`, `js/connect.js`, `js/api.js`, GitHub Pages |
| Deepak Kumar | New Bill screen, Settings page | `billing.html`, `js/billing.js`, `js/calc.js`, `settings.html`, `js/settings.js` |
| Gautam Kumar | Products, Dashboard, Reports page, design, installable app | `products.html`, `js/products.js`, `index.html`, `js/dashboard.js`, `reports.html`, `js/reports.js`, `css/style.css`, `manifest.json`, `sw.js` |
| Gyanshu Kumar | Sales History, Invoice, invoice files, testing | `history.html`, `js/history.js`, `invoice.html`, `js/invoice.js`, `js/invoice-template.js`, `js/invoice-files.js`, `tests/*` |
| Harsh Kumar | Database, backup and restore | `db/schema.sql`, `db/seed.sql`, `js/data/backup.js` |

## How it works
The pages ask for data with addresses like `GET /api/products` or `POST /api/bills`, through `api()` in
`js/api.js`. There is no server: `js/data/router.js` sends each request to the right function in
`js/data/`, which runs SQL on the shop's `billing.db`. For every request the data layer
1. waits its turn, so two open tabs can never save over each other,
2. reads `billing.db` from the folder and opens it with sql.js,
3. runs the request (a bill is saved inside one SQL transaction),
4. if something changed, writes the file back. The browser writes to a temporary file first and
   only then replaces `billing.db`, so the file is never left half-written. If the request fails,
   nothing is written.

Invoice files are written separately, in the background (`js/invoice-files.js`): in a real folder the
browser checks every file it writes, which takes a moment per file. So saving a bill only writes
`billing.db`, and every page, when it opens, writes the invoice files that are still missing, showing a
small note while it works. If the page is closed half-way, the next page carries on.

`js/calc.js` holds the billing formula. The New Bill page and the data layer both use it, so the live
total always matches the saved bill. All money is stored as whole paise (Rs 10.50 is stored as 1050).

## Folders
- `*.html`, `css/`, `icons/`, `manifest.json`, `sw.js`: the pages, styles and installable-app files
- `js/`: page scripts and shared helpers; `js/data/`: the data layer
- `lib/`: sql.js (SQLite for the browser), MIT licence
- `db/`: table definitions and sample products (`js/data/sample.js` makes the sample sales)
- `tests/`: test scripts and a small local web server

## Running it on your own computer (for development)
Needs Node.js 24 or newer; nothing has to be installed with npm.
```
npm run serve
```
Then open http://localhost:3100/retail-billing-app/ in Chrome. See `tests/README.md` for the tests.
