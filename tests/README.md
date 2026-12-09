# Tests

These scripts check the app while it is running. They create and change data, so run them on a
**separate copy** of the app (never on your real `db/billing.db`), on port 3100.

## API checks
1. Copy the project to another folder and delete `db/billing.db` there (if it exists).
2. In that copy, start the app on port 3100 (Command Prompt):
   ```
   set PORT=3100
   npm start
   ```
3. In a second terminal, run:
   ```
   node tests/api-basic.test.js
   node tests/api-endsem.test.js
   ```

- `api-basic.test.js`: products, billing maths, stock limits, history, dashboard, wrong inputs (42 checks)
- `api-endsem.test.js`: IGST, sales report, CSV, settings, backup and restore (50 checks)

## Browser checks
The browser test expects the sample data exactly as it is on the first run, so it needs its own fresh database:
stop the app, delete `db/billing.db` in the copy, start it again on port 3100, then run:
```
node tests/browser.test.js
```
It opens the real pages in headless Google Chrome (installed in its default place), fills forms, clicks buttons,
checks phone-size screens (61 checks) and saves screenshots in `tests/shots`.

Each script prints PASS or FAIL for every check and `ALL PASSED` at the end.
