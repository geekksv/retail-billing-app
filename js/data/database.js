// Opens the shop's database file (billing.db) from the data folder, runs one request
// on it, and writes it back. It works the same in the browser and in the tests;
// only the "folder" object passed in is different (see js/folder.js).
import { localDate } from '../format.js';
import { invoiceFilesToWrite } from './bills.js';
import { addSampleSales } from './sample.js';

export const DB_FILE = 'billing.db';
const BACKUP_FOLDER = 'backups';
const BACKUPS_KEPT = 7;
export const INVOICE_FOLDER = 'invoices';

// An error whose message is safe to show to the user.
export function dataError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// Gives sql.js the same small set of methods the routes use:
// all() for many rows, get() for one row, run() for a change.
function queries(db) {
  const all = (sql, ...params) => {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  };

  return {
    all,
    get: (sql, ...params) => all(sql, ...params)[0],
    run(sql, ...params) {
      db.run(sql, params);
      return {
        changes: db.getRowsModified(),
        lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0],
      };
    },
    exec: (sql) => db.exec(sql),
  };
}

// Makes sure the tables are there and up to date.
function prepare(db, schemaSql) {
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(schemaSql);

  // Databases made before IGST was added don't have the new columns, so add them.
  const columns = db.exec('PRAGMA table_info(bills)')[0].values.map((column) => column[1]);
  if (!columns.includes('igst')) {
    db.exec('ALTER TABLE bills ADD COLUMN is_interstate INTEGER NOT NULL DEFAULT 0');
    db.exec('ALTER TABLE bills ADD COLUMN igst INTEGER NOT NULL DEFAULT 0');
  }
}

// Lets only one request use the file at a time, even across browser tabs.
// Without this, two tabs could each save a bill and one bill would be lost.
let queue = Promise.resolve();
function oneAtATime(task) {
  const locks = globalThis.navigator?.locks;
  if (locks) return locks.request('retail-billing-data', task);
  const result = queue.then(task, task);
  queue = result.catch(() => {});
  return result;
}

export function createStore({ SQL, folder, schemaSql, seedSql, now = () => new Date() }) {
  async function hasData() {
    return (await folder.read(DB_FILE)) !== null;
  }

  // Starts a new shop in an empty folder: empty, with the sample products, or with
  // the sample products and about five weeks of sample sales (for trying the app).
  async function create({ sample = false, sales = false } = {}) {
    return oneAtATime(async () => {
      if (await hasData()) throw dataError('This folder already has shop data');
      const db = new SQL.Database();
      try {
        prepare(db, schemaSql);
        const context = { q: queries(db), now: now() };
        if (sample) {
          db.exec(seedSql);
          if (sales) addSampleSales(context);
        } else {
          db.run("INSERT INTO settings (id, shop_name, address, phone, gstin) VALUES (1, 'My Shop', '', '', '')");
        }
        await folder.write(DB_FILE, db.export());
      } finally {
        db.close();
      }
    });
  }

  // Before the first change of each day, the file as it was is copied to the
  // backups folder. Only the last few days are kept.
  async function dailyBackup(oldBytes) {
    const name = `billing-${localDate(now())}.db`;
    if (await folder.exists(`${BACKUP_FOLDER}/${name}`)) return;
    await folder.write(`${BACKUP_FOLDER}/${name}`, oldBytes);

    const backups = (await folder.list(BACKUP_FOLDER))
      .filter((file) => /^billing-\d{4}-\d{2}-\d{2}\.db$/.test(file))
      .sort();
    for (const old of backups.slice(0, -BACKUPS_KEPT)) await folder.remove(`${BACKUP_FOLDER}/${old}`);
  }

  // Runs handler({ q, now }) on a fresh copy of the database.
  // When change is true and the handler finishes without an error, the database
  // is written back. If the handler throws, nothing is written, so the file stays as it was.
  async function run(handler, { change = false } = {}) {
    return oneAtATime(async () => {
      const bytes = await folder.read(DB_FILE);
      if (!bytes) throw dataError('The data folder has no billing.db file. Reload the page to connect a folder.', 409);

      const db = new SQL.Database(bytes);
      try {
        prepare(db, schemaSql);
        const result = handler({ q: queries(db), now: now() });

        if (change) {
          await dailyBackup(bytes);
          // The browser writes to a temporary file and swaps it in only when it is
          // complete, so a crash in the middle never leaves a half-written database.
          await folder.write(DB_FILE, db.export());
        }
        return result;
      } finally {
        db.close();
      }
    });
  }

  // Invoice files are not written while a bill is saved: on a real folder the browser
  // checks every file it writes, which takes a moment per file. Instead the pages call
  // these two after they open: the first finds the bills whose invoice file is missing
  // (or all bills, to write them again), the second writes them one by one.
  async function invoiceFiles({ all = false } = {}) {
    const existing = new Set(all ? [] : await folder.list(INVOICE_FOLDER));
    return run(({ q }) => invoiceFilesToWrite(q, existing));
  }

  async function writeInvoiceFiles(files, onProgress = () => {}) {
    for (const [index, file] of files.entries()) {
      await folder.write(file.path, file.content);
      onProgress(index + 1, files.length);
    }
  }

  return { hasData, create, run, invoiceFiles, writeInvoiceFiles, folderName: folder.name };
}
