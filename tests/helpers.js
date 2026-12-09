// Shared code for the data tests. They run the real data layer (js/data) in Node.js,
// with a normal folder on disk in place of the folder the shopkeeper picks.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createStore } from '../js/data/database.js';
import { createRouter } from '../js/data/router.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const initSqlJs = require('../lib/sql-wasm.js');
const SQL = await initSqlJs({ locateFile: (file) => path.join(root, 'lib', file) });

export const schemaSql = fs.readFileSync(path.join(root, 'db', 'schema.sql'), 'utf8');
export const seedSql = fs.readFileSync(path.join(root, 'db', 'seed.sql'), 'utf8');
export { SQL };

// The same methods as the browser's folder (js/folder.js), on a folder on disk.
export function diskFolder(dir) {
  const full = (file) => path.join(dir, file);
  return {
    name: path.basename(dir),
    async read(file) {
      try { return new Uint8Array(fs.readFileSync(full(file))); } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async exists(file) { return fs.existsSync(full(file)); },
    async write(file, data) {
      fs.mkdirSync(path.dirname(full(file)), { recursive: true });
      fs.writeFileSync(full(file), data);
    },
    async list(folder) { return fs.existsSync(full(folder)) ? fs.readdirSync(full(folder)) : []; },
    async remove(file) { fs.rmSync(full(file)); },
  };
}

export function tempFolder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'rb-data-'));
}

// A new shop in a new empty folder. call() answers { status, data } like a web API:
// 200 when it worked, otherwise the error's status (400 wrong input, 404 not found).
export async function newShop({ sample = true, dir = tempFolder(), now } = {}) {
  const store = createStore({ SQL, folder: diskFolder(dir), schemaSql, seedSql, now });
  if (!(await store.hasData())) await store.create({ sample });
  const request = createRouter(store);
  async function call(url, method = 'GET', body) {
    try {
      const data = await request(method, url, body === undefined ? undefined : structuredClone(body));
      return { status: 200, data };
    } catch (error) {
      if (!error.status) throw error; // a real bug: let the test crash loudly
      return { status: error.status, data: { error: error.message } };
    }
  }
  return { dir, store, call };
}

let failed = 0;
export function check(label, ok, extra = '') {
  if (!ok) failed++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label} ${extra}`);
}
export function finish() {
  console.log(failed ? `\n${failed} FAILED` : '\nALL PASSED');
  process.exitCode = failed ? 1 : 0;
}
