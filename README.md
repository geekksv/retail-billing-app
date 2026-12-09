<div align="center">

# Retail Billing App

**GST billing, stock and sales reports for a small shop: it runs in the browser and keeps every bill in a folder on the shop's own computer.**

[![Live app](https://img.shields.io/badge/live-geekksv.github.io%2Fretail--billing--app-0f6b5c?style=flat-square)](https://geekksv.github.io/retail-billing-app/)
[![Tests](https://img.shields.io/badge/automated%20checks-260%20passing-0f6b5c?style=flat-square)](#testing)
[![No server](https://img.shields.io/badge/server-none-5f6e6a?style=flat-square)](#how-it-works)
[![SQLite](https://img.shields.io/badge/database-SQLite%20(sql.js)-5f6e6a?style=flat-square)](https://github.com/sql-js/sql.js)

[**Open the app**](https://geekksv.github.io/retail-billing-app/) · [How it works](#how-it-works) · [Screenshots](#screenshots) · [Testing](#testing) · [Team](#team)

<img src="docs/screenshots/dashboard.png" alt="Dashboard of the Retail Billing App with sales figures, a 14-day chart, top products and payment modes" width="860">

</div>

---

## Why this app

Most small shops still bill with a bill book and a calculator. That means GST mistakes, stock counted by hand, old bills that are hard to find, and no idea at the end of the month how much was sold or collected as GST.

Billing software exists, but it is usually paid, needs an account, or uploads the shop's data to someone else's server. **Retail Billing App** is different:

- **Open a link, nothing to install.** It runs fully in Chrome or Edge.
- **Your data stays with you.** Products, bills and invoices are saved in a folder *you* choose on your computer. Nothing is uploaded, so no login is needed.
- **Correct GST every time.** CGST + SGST for local customers, IGST for customers from another state, worked out by one shared formula.
- **Safe by design.** One save at a time, all-or-nothing bills, a file that is never left half-written, and automatic daily backups.

## Features

| | |
|---|---|
| **Dashboard** | Today's, this month's and all-time sales, average bill, GST collected, items sold, stock value, low stock, a 14-day sales chart, top products, payment modes and recent bills |
| **New Bill** | Product search (Enter adds the first match), quantities capped to stock, discount, Cash / UPI / Card, CGST + SGST or IGST, live totals |
| **Invoice** | Printable tax invoice or PDF; every bill is also saved as its own file in the folder |
| **Products** | Add, edit, delete and search; low-stock rows highlighted |
| **Sales History** | Search by invoice number, customer or phone; filter by date; reopen and reprint |
| **Reports** | Sales between any two dates, day by day, top products and payment modes; CSV download for Excel |
| **Settings** | Shop details for the invoice, the connected data folder, backup download and restore |
| **Sample shop** | 12 products and five weeks of realistic sales ending today, to try every page at once |
| **Installable** | Install it from the browser like a normal program; it opens without internet once it has been opened |

## Screenshots

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/connect.png" alt="Connect your data folder screen"><br><sub><b>First visit:</b> choose a data folder</sub></td>
    <td width="50%"><img src="docs/screenshots/billing.png" alt="New Bill screen"><br><sub><b>New Bill:</b> discount first, then GST, live total</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/invoice.png" alt="Invoice page"><br><sub><b>Invoice:</b> print or save as PDF</sub></td>
    <td><img src="docs/screenshots/billing-igst.png" alt="IGST bill"><br><sub><b>IGST:</b> for a customer from another state</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/reports.png" alt="Sales report"><br><sub><b>Reports:</b> any date range, CSV download</sub></td>
    <td><img src="docs/screenshots/settings.png" alt="Settings page"><br><sub><b>Settings:</b> shop details, data folder, backups</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/products.png" alt="Products page"><br><sub><b>Products:</b> low stock marked</sub></td>
    <td><img src="docs/screenshots/history.png" alt="Sales history"><br><sub><b>Sales History:</b> search and filter</sub></td>
  </tr>
</table>

<p align="center">
  <img src="docs/screenshots/phone-dashboard.png" alt="Dashboard on a phone-sized screen" width="200">
  &nbsp;
  <img src="docs/screenshots/phone-billing.png" alt="New Bill on a phone-sized screen" width="200">
  &nbsp;
  <img src="docs/screenshots/phone-invoice.png" alt="Invoice on a phone-sized screen" width="200">
  <br><sub>Every page also fits a narrow window</sub>
</p>

## Getting started

1. Open **https://geekksv.github.io/retail-billing-app/** in **Google Chrome** or **Microsoft Edge** on a laptop or desktop.
2. Click **Connect folder**. For a new shop, make an empty folder, for example `Documents/Shop Data`. When Chrome asks whether the site may edit files there, allow it.
3. Choose **Try the sample shop** to explore with five weeks of sample sales, or **Start with an empty shop** for real use. Use a separate folder for each.
4. Next time, open the same link. If Chrome asks, click **Open my data** → **Allow** (pick *Allow on every visit* to skip this).

> [!TIP]
> To move the shop to another computer, copy the folder there and choose it in the app. Keep the folder inside Google Drive or OneDrive on your computer and it is backed up online automatically.

## How it works

<p align="center"><img src="docs/images/architecture.svg" alt="Architecture: GitHub Pages serves the app's files; the browser runs the pages, the data layer and SQLite; all data is read from and written to a folder on the shopkeeper's computer" width="900"></p>

GitHub Pages only serves the app's files; it never sees any shop data. In the browser, every page asks for data with addresses such as `GET /api/products` or `POST /api/bills` through `api()` in [`js/api.js`](js/api.js). There is no server: the **data layer** in [`js/data/`](js/data/) answers these requests by running SQL on the shop's `billing.db` with **SQLite compiled to WebAssembly** ([sql.js](https://github.com/sql-js/sql.js)), and [`js/folder.js`](js/folder.js) reads and writes the folder through the browser's **File System Access API**.

### Opening the app

<p align="center"><img src="docs/images/connect-flow.svg" alt="Flow: check the browser, use the remembered folder or choose one, then open the data or start a new shop" width="900"></p>

The chosen folder is remembered in the browser (IndexedDB), so it is picked only once. SQLite (about 700 KB) starts loading while the user is still choosing the folder, so the connect screen appears immediately.

### Saving safely

<p align="center"><img src="docs/images/save-flow.svg" alt="Saving: wait for turn, read billing.db, check and save in a transaction, write a new copy and swap it in; any error writes nothing" width="900"></p>

Every change goes through `store.run()` in [`js/data/database.js`](js/data/database.js):

1. **One at a time.** The Web Locks API makes saves wait for each other, even across browser tabs.
2. **Fresh data.** The latest `billing.db` is read from the folder for every request.
3. **All or nothing.** A bill is saved between `BEGIN` and `COMMIT`; prices come from the database, never from the page, and stock can never go below zero.
4. **Never half-written.** The browser writes the new file to a temporary copy and only then replaces `billing.db`. If anything fails, nothing is written.
5. **Daily backups.** Before the first change of each day, the old file is copied to `backups/`; the last seven days are kept.

Invoice files are written separately, in the background ([`js/invoice-files.js`](js/invoice-files.js)). In a real folder the browser checks every file it writes, which takes a moment per file, so saving a bill only writes `billing.db`. Each page then writes any missing invoice files with a small progress note, and carries on after a reload.

### The data folder

<p align="center"><img src="docs/images/data-folder.svg" alt="The data folder contains billing.db, an invoices folder with one HTML file per bill, and a backups folder" width="680"></p>

### Database

<p align="center"><img src="docs/images/data-model.svg" alt="Tables: products, bills, bill_items and settings" width="900"></p>

All money is stored as **whole paise** (₹10.50 is stored as `1050`), because JavaScript cannot store most decimal numbers exactly. Each bill item keeps its own copy of the product's name, price and GST, so an old invoice never changes when a product is edited. `CHECK` rules and foreign keys stop negative stock and items that point to nothing. A database from the earlier version is upgraded automatically when it is opened.

### Billing and GST

The price of a product does not include GST. On each line the discount comes off first and GST is charged on the rest. There is only one copy of this formula, [`js/calc.js`](js/calc.js), used by the New Bill page for the live total and by the data layer when saving.

| 2 items of ₹100, 10% discount, 18% GST | Local customer | Customer from another state |
|---|---:|---:|
| Subtotal | ₹200.00 | ₹200.00 |
| Discount | −₹20.00 | −₹20.00 |
| GST | CGST ₹16.20 + SGST ₹16.20 | IGST ₹32.40 |
| **Total** | **₹212.40** | **₹212.40** |

## Tech stack

| Part | Technology |
|---|---|
| Pages | HTML, CSS, JavaScript (ES modules), no framework and no build step |
| Database | SQLite through [sql.js](https://github.com/sql-js/sql.js) 1.17 (WebAssembly, MIT licence), in `lib/` |
| Data folder | File System Access API, Web Locks API, IndexedDB |
| Hosting | GitHub Pages (static files only) |
| Offline and install | Service worker and web app manifest |
| Tests | Node.js scripts and headless Google Chrome |

## Project structure

```
├─ index.html, billing.html, products.html, history.html,
│  invoice.html, reports.html, settings.html     the seven pages
├─ css/style.css                                  one stylesheet (screen, phone, print)
├─ js/
│  ├─ api.js, connect.js, folder.js               link to the data layer, connect screen, folder access
│  ├─ calc.js, format.js                          GST formula, money and dates
│  ├─ invoice-template.js, invoice-files.js       invoice page and file, background writing
│  ├─ billing.js, dashboard.js, ...               one script per page
│  └─ data/                                       the data layer
│     ├─ router.js, database.js                   request routing, safe reading and saving
│     ├─ products.js, bills.js, dashboard.js,
│     │  reports.js, settings.js, backup.js       one file per area, same SQL as a server would run
│     └─ sample.js                                the sample shop's five weeks of sales
├─ db/schema.sql, db/seed.sql                     tables and sample products
├─ lib/                                           sql.js
├─ docs/                                          diagrams and screenshots for this README
├─ manifest.json, sw.js, icons/                   installable app
└─ tests/                                         test scripts and a small local web server
```

## Testing

All checks pass, including a full browser run against the live website.

| Script | What it checks | Checks |
|---|---|---:|
| `tests/data-basic.test.js` | Products, billing maths, stock limits, history, dashboard, wrong inputs | 40 |
| `tests/data-endsem.test.js` | IGST, sales report, CSV, settings, backup and restore | 45 |
| `tests/data-folder.test.js` | Failed saves leave the file untouched, invoice files, daily backups, two tabs saving at once, old databases, the sample shop's sales, every dashboard figure, the site files | 69 |
| `tests/browser.test.js` | The real pages in headless Chrome: connect screens, forms, downloads, the folder's files, slow-folder writes with a reload half-way, phone-size screens, the welcome page | 106 |
| | **Total** | **260** |

```bash
npm test                     # data checks (Node.js 24+, nothing to install)
npm run test:browser         # browser checks on a local copy
BASE=https://geekksv.github.io/retail-billing-app npm run test:browser   # ... or on the live site
```

A test cannot click Chrome's folder picker, so the browser test uses the browser's own private storage as the data folder, and makes every file write slow to match a real folder. See [`tests/README.md`](tests/README.md).

## Run it locally

```bash
git clone https://github.com/geekksv/retail-billing-app.git
cd retail-billing-app
npm run serve                # http://localhost:3100/retail-billing-app/
```

No packages need to be installed. The local server serves the app under the same kind of address as GitHub Pages.

## Browser support

| Browser | Works |
|---|---|
| Google Chrome, Microsoft Edge (Windows, macOS, Linux) | Yes |
| Firefox, Safari, phone browsers | Not yet: they cannot save to a folder on the computer. The app shows a clear message instead. |

## Team

IIT Patna, Hybrid UG program in Computer Science & Data Analytics, Capstone-I, **Group 20**.

| Member | Part |
|---|---|
| **Keshav Kumar** | Data layer, data folder and safe saving, connect screen, GitHub Pages, joining the parts |
| **Deepak Kumar** | New Bill screen, GST formula (`calc.js`), IGST option, Settings page |
| **Gautam Kumar** | Products, Dashboard and Reports pages, design, installable app |
| **Gyanshu Kumar** | Sales History, Invoice page, invoice files, test scripts |
| **Harsh Kumar** | Database design, sample data, backup and restore |

## Project timeline

| Stage | What we had |
|---|---|
| **Mid-sem** (Nov 2026) | Products, New Bill, Invoice, Sales History and Dashboard on a local Node.js + Express server |
| **End-sem, first version** | Sales report and CSV, Settings, backup and restore, IGST, installable app; still a local server |
| **Final** (Dec 2026) | No server: runs from GitHub Pages with all data in the shop's own folder; invoice files, daily backups, a fuller dashboard and a sample shop |

The local-server version is kept in this repository's history (first commit).

## Roadmap

- [ ] Firefox, Safari and phones (data in the browser's own storage, with export to a folder)
- [ ] Barcode scanner on the New Bill screen
- [ ] Send invoices on WhatsApp or by e-mail
- [ ] Export for GST returns

## Acknowledgements

[sql.js](https://github.com/sql-js/sql.js) (MIT) brings SQLite to the browser. Built as a Capstone-I project at the Indian Institute of Technology Patna.
