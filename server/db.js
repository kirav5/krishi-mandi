import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.env.KRISHI_DB || join(root, 'data', 'krishi.db');
if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });

export const db = new DatabaseSync(file);
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('farmer','merchant')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL,
  district TEXT NOT NULL,
  village TEXT DEFAULT '',
  lang TEXT DEFAULT 'hi',
  land_acres REAL,
  firm_name TEXT,
  buys TEXT DEFAULT '[]',
  capacity_q INTEGER,
  about TEXT DEFAULT '',
  kyc_status TEXT NOT NULL DEFAULT 'none' CHECK (kyc_status IN ('none','verified')),
  kyc_json TEXT,
  kyc_at TEXT,
  is_demo INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS otps (
  phone TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS kyc_requests (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  state TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'started',
  payload TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY,
  farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop TEXT NOT NULL,
  variety TEXT DEFAULT '',
  qty_q REAL NOT NULL,
  qty_left_q REAL NOT NULL,
  price_per_q REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready','upcoming','sold','closed')),
  available_from TEXT NOT NULL,
  grade TEXT DEFAULT 'FAQ',
  moisture_pct REAL,
  organic INTEGER DEFAULT 0,
  needs_transport INTEGER DEFAULT 0,
  area_acres REAL,
  note TEXT DEFAULT '',
  source TEXT DEFAULT 'manual',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS listings_crop ON listings(crop, status);
CREATE TABLE IF NOT EXISTS requirements (
  id INTEGER PRIMARY KEY,
  merchant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop TEXT NOT NULL,
  qty_q REAL NOT NULL,
  price_per_q REAL NOT NULL,
  needed_by TEXT NOT NULL,
  delivery_place TEXT DEFAULT '',
  grade TEXT DEFAULT 'FAQ',
  pickup INTEGER DEFAULT 1,
  note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS offers (
  id INTEGER PRIMARY KEY,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  requirement_id INTEGER REFERENCES requirements(id) ON DELETE SET NULL,
  farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  merchant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  started_by TEXT NOT NULL CHECK (started_by IN ('farmer','merchant')),
  last_by TEXT NOT NULL CHECK (last_by IN ('farmer','merchant')),
  qty_q REAL NOT NULL,
  price_per_q REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected','withdrawn','expired')),
  batch_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS offer_events (
  id INTEGER PRIMARY KEY,
  offer_id INTEGER NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  by_role TEXT NOT NULL,
  kind TEXT NOT NULL,
  qty_q REAL,
  price_per_q REAL,
  note TEXT DEFAULT '',
  at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS deals (
  id INTEGER PRIMARY KEY,
  offer_id INTEGER NOT NULL UNIQUE REFERENCES offers(id) ON DELETE CASCADE,
  listing_id INTEGER NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  farmer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  merchant_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  crop TEXT NOT NULL,
  qty_q REAL NOT NULL,
  price_per_q REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'agreed' CHECK (status IN ('agreed','picked_up','paid')),
  picked_up_at TEXT,
  paid_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS ratings (
  id INTEGER PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  from_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (deal_id, from_id)
);
CREATE TABLE IF NOT EXISTS prices (
  id INTEGER PRIMARY KEY,
  crop TEXT NOT NULL,
  mandi TEXT NOT NULL,
  state TEXT NOT NULL,
  day TEXT NOT NULL,
  min_price REAL NOT NULL,
  max_price REAL NOT NULL,
  modal_price REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS prices_crop ON prices(crop, day);
`);

export const q = {
  get: (sql, ...p) => db.prepare(sql).get(...p),
  all: (sql, ...p) => db.prepare(sql).all(...p),
  run: (sql, ...p) => db.prepare(sql).run(...p),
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
