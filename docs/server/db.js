// Browser stand-in for server/db.js, used only by the static (GitHub Pages) build.
// Same exports (db, q, tx), but the database is SQLite compiled to WebAssembly
// (sql.js) and is kept in this browser's localStorage. Every visitor has their
// own copy of the demo data; nothing is sent to a server.
import { SCHEMA } from './schema.js';

const KEY = 'krishi_static_db_v1';

if (new URLSearchParams(location.search).get('reset') === '1') {
  localStorage.removeItem(KEY);
  localStorage.removeItem('krishi_static_cookie');
}

const SQL = await globalThis.initSqlJs({ locateFile: (f) => new URL(`../vendor/${f}`, import.meta.url).href });

function fromBase64(s) {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

let saved = null;
try {
  const s = localStorage.getItem(KEY);
  if (s) saved = fromBase64(s);
} catch { /* a damaged copy is thrown away and the demo data is built again */ }

export const db = saved ? new SQL.Database(saved) : new SQL.Database();
db.exec('PRAGMA foreign_keys = ON;');
db.exec(SCHEMA);

let dirty = !saved;
const clean = (params) => params.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v));

export const q = {
  get(sql, ...p) {
    const st = db.prepare(sql);
    try {
      st.bind(clean(p));
      return st.step() ? st.getAsObject() : undefined;
    } finally { st.free(); }
  },
  all(sql, ...p) {
    const st = db.prepare(sql);
    const rows = [];
    try {
      st.bind(clean(p));
      while (st.step()) rows.push(st.getAsObject());
    } finally { st.free(); }
    return rows;
  },
  run(sql, ...p) {
    db.run(sql, clean(p));
    dirty = true;
    return { lastInsertRowid: db.exec('SELECT last_insert_rowid()')[0].values[0][0], changes: db.getRowsModified() };
  },
};

export function tx(fn) {
  db.exec('BEGIN');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** Save the database to this browser. Called after every request that changes something. */
export function persist() {
  if (!dirty) return;
  const bytes = db.export();
  db.exec('PRAGMA foreign_keys = ON;'); // export() resets connection settings
  try {
    localStorage.setItem(KEY, toBase64(bytes));
    dirty = false;
  } catch (e) {
    console.warn('Could not save the demo data in this browser', e);
  }
}
