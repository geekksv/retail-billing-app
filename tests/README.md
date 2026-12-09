# Tests

Needs Node.js 24 or newer. Nothing has to be installed with npm.

## Data checks
These run the real data layer (`js/data`) in Node.js, with a temporary folder on disk in place of the
folder the shopkeeper picks. They never touch any real shop data.
```
npm test
```
- `data-basic.test.js`: products, billing maths, stock limits, history, dashboard, wrong inputs
- `data-endsem.test.js`: IGST, sales report, CSV, settings, backup and restore
- `data-folder.test.js`: the data folder: billing.db, invoice files, failed saves leave the file
  untouched, daily backups, two tabs saving at once, opening an old database, the sample shop's sales,
  the dashboard numbers, and the site files

## Browser checks
```
npm run test:browser
```
Starts the app at http://localhost:3100/retail-billing-app/ (the same kind of address as GitHub Pages),
opens it in headless Google Chrome, connects a data folder through the real connect screens (sample shop),
checks the dashboard, fills forms,
clicks buttons, downloads the backup and CSV, checks the files saved in the folder and checks phone-size
screens. Screenshots are saved in `tests/shots`.

Chrome is looked for in its usual place on Windows, macOS and Linux; set `CHROME` to its path otherwise.
Because a test can't click the browser's folder picker, the app uses the browser's own private storage
as the data folder during this test (see `testMode` in `js/folder.js`). Everything else is the same.
Writing to a real folder is slower, so for the sample shop the test also makes every file write slow
(`rb-test-write-delay`) and reloads the page while invoice files are still being written.

## Manual checks on the live site
The real folder picker and Chrome's "Allow" question can only be checked by hand:
1. Open the site in Chrome, choose a new empty folder, start with sample products, make a bill.
2. Check the folder has `billing.db`, `invoices/INV-0001.html` and `backups/`.
3. Close Chrome, open the site again: after "Open my data" and "Allow" the bill is still there.
4. Open the site in two tabs and save a bill in each: both are in Sales History.
5. Repeat in Microsoft Edge, and on a Windows computer.

Each script prints PASS or FAIL for every check and `ALL PASSED` at the end.
