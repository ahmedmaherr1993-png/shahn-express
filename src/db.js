import fs from 'node:fs';
import { createClient } from '@libsql/client';
import { dataDir } from './config.js';

// محليًا: ملف SQLite في مجلد data. في الإنتاج: قاعدة Turso عبر متغيرات البيئة.
//   DB_URL=libsql://xxxxx.turso.io
//   DB_AUTH_TOKEN=xxxxx
const url = process.env.DB_URL || 'file:./data/app.db';
if (url.startsWith('file:')) fs.mkdirSync(dataDir, { recursive: true });

const client = createClient({
  url,
  authToken: process.env.DB_AUTH_TOKEN,
});

export const db = client;

// ===== مساعدات موجزة (كلها async) =====
export async function run(sql, args = []) {
  return client.execute({ sql, args });
}
export async function get(sql, args = []) {
  const r = await client.execute({ sql, args });
  return r.rows[0] || null;
}
export async function all(sql, args = []) {
  const r = await client.execute({ sql, args });
  return r.rows;
}
// رقم الصف المُدرَج آخرًا (يرجع BigInt من libSQL)
export function lastId(result) {
  return Number(result.lastInsertRowid);
}

export function now() {
  return new Date().toISOString();
}

// ===== تهيئة الجداول =====
export async function initDb() {
  try { await client.execute('PRAGMA foreign_keys = ON;'); } catch { /* remote */ }
  await client.executeMultiple(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      role          TEXT NOT NULL DEFAULT 'customer',
      name          TEXT NOT NULL,
      phone         TEXT,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at    TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      code            TEXT NOT NULL UNIQUE,
      customer_id     INTEGER NOT NULL,
      recipient_name  TEXT NOT NULL,
      recipient_phone TEXT NOT NULL,
      city            TEXT,
      pickup_address  TEXT NOT NULL,
      dropoff_address TEXT NOT NULL,
      package_desc    TEXT,
      weight          REAL,
      cod_amount      REAL NOT NULL DEFAULT 0,
      payment_type    TEXT NOT NULL DEFAULT 'cod',
      notes           TEXT,
      status          TEXT NOT NULL DEFAULT 'new',
      courier         TEXT,
      carrier_ref     TEXT,
      carrier_name    TEXT,
      created_at      TEXT NOT NULL,
      updated_at      TEXT NOT NULL,
      FOREIGN KEY (customer_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS order_events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id   INTEGER NOT NULL,
      status     TEXT NOT NULL,
      note       TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id)
    );

    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status   ON orders(status);
    CREATE INDEX IF NOT EXISTS idx_events_order    ON order_events(order_id);
  `);
}
