import fs from 'node:fs';
import { createRequire } from 'node:module';
import { dataDir } from './config.js';

// استيراد ملف المنتجات بـ require عشان يتضمّن تلقائيًا في حزمة Vercel
const require = createRequire(import.meta.url);
const productsSeed = require('./products-seed.json');

// محليًا: ملف SQLite في مجلد data. في الإنتاج: قاعدة Turso عبر متغيرات البيئة.
const url = process.env.DB_URL || 'file:./data/app.db';
if (url.startsWith('file:')) fs.mkdirSync(dataDir, { recursive: true });

// file: يحتاج العميل الأصلي (محلي). الريموت (libsql/https/wss) يستخدم عميل الويب
// النقي (بدون ملفات native) عشان يشتغل على البيئات السحابية زي Vercel.
const { createClient } = url.startsWith('file:')
  ? await import('@libsql/client')
  : await import('@libsql/client/web');

const client = createClient({ url, authToken: process.env.DB_AUTH_TOKEN });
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
export function lastId(result) {
  return Number(result.lastInsertRowid);
}
export function now() {
  return new Date().toISOString();
}

// ===== تهيئة الجداول =====
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    role          TEXT NOT NULL DEFAULT 'customer',
    name          TEXT NOT NULL,
    phone         TEXT,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS orders (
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
  )`,
  `CREATE TABLE IF NOT EXISTS order_events (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL,
    status     TEXT NOT NULL,
    note       TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  )`,
  `CREATE TABLE IF NOT EXISTS products (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    slug       TEXT UNIQUE,
    name       TEXT NOT NULL,
    image      TEXT,
    category   TEXT,
    price      REAL NOT NULL DEFAULT 0,
    old_price  REAL,
    active     INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS order_items (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id   INTEGER NOT NULL,
    product_id INTEGER,
    name       TEXT NOT NULL,
    price      REAL NOT NULL DEFAULT 0,
    qty        INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (order_id) REFERENCES orders(id)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status)`,
  `CREATE INDEX IF NOT EXISTS idx_events_order ON order_events(order_id)`,
  `CREATE INDEX IF NOT EXISTS idx_products_category ON products(category)`,
  `CREATE INDEX IF NOT EXISTS idx_items_order ON order_items(order_id)`,
  `CREATE TABLE IF NOT EXISTS governorate_pricing (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    governorate TEXT UNIQUE,
    fee REAL NOT NULL DEFAULT 100,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS merchant_transfers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    merchant_id INTEGER NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    note TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_transfers_merchant ON merchant_transfers(merchant_id)`,
];

// ترحيلات: تضيف أعمدة جديدة للجداول الموجودة (تتجاهل لو العمود موجود)
const MIGRATIONS = [
  "ALTER TABLE users ADD COLUMN brand_name TEXT",
  "ALTER TABLE users ADD COLUMN governorate TEXT",
  "ALTER TABLE users ADD COLUMN shipment_nature TEXT",
  "ALTER TABLE users ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1",
  "ALTER TABLE users ADD COLUMN agreed_terms INTEGER NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN type TEXT NOT NULL DEFAULT 'collect_deliver'",
  "ALTER TABLE orders ADD COLUMN order_value REAL NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN replacement_value REAL NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN shipping_fee REAL NOT NULL DEFAULT 100",
  "ALTER TABLE orders ADD COLUMN collected_amount REAL NOT NULL DEFAULT 0",
  "ALTER TABLE orders ADD COLUMN governorate TEXT",
  "ALTER TABLE orders ADD COLUMN area TEXT",
  "ALTER TABLE users ADD COLUMN pickup_prov TEXT",
  "ALTER TABLE users ADD COLUMN pickup_city TEXT",
  "ALTER TABLE users ADD COLUMN pickup_area TEXT",
  "ALTER TABLE users ADD COLUMN pickup_street TEXT",
  "ALTER TABLE orders ADD COLUMN courier_phone TEXT",
  "ALTER TABLE orders ADD COLUMN printed_at TEXT",
  // المبلغ المسجّل عند شركة الشحن (اللي المندوب هيحصّله فعلًا) ووقت آخر إرسال مننا
  "ALTER TABLE orders ADD COLUMN carrier_cod REAL",
  "ALTER TABLE orders ADD COLUMN carrier_cod_at TEXT",
];

export async function initDb() {
  try { await client.execute('PRAGMA foreign_keys = ON'); } catch { /* remote may ignore */ }
  for (const stmt of SCHEMA) {
    await client.execute(stmt);
  }
  for (const stmt of MIGRATIONS) {
    try { await client.execute(stmt); } catch { /* العمود موجود بالفعل */ }
  }
  await removeShippingFees();
}

// إلغاء رسوم الشحن من الشحنات القديمة — مرة واحدة بس. الأرقام الأصلية بتتحفظ في
// orders_before_fee_removal، ووجود الجدول ده هو اللي بيمنع التكرار (الكل في transaction واحدة).
// شحنة متسجّل مبلغها عند J&T شامل الشحن بتفضل زي ما هي، لأن المندوب هيحصّل المبلغ ده فعلًا.
export async function removeShippingFees() {
  if (await get("SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = 'orders_before_fee_removal'")) return;
  const feeInCollected = `shipping_fee > 0 AND type IN ('collect_deliver','deliver_only')
    AND collected_amount = (CASE type WHEN 'collect_deliver' THEN order_value ELSE 0 END) + shipping_fee
    AND (carrier_ref IS NULL OR carrier_cod IS NULL OR carrier_cod = collected_amount - shipping_fee)`;
  try {
    await client.batch([
      `CREATE TABLE orders_before_fee_removal AS
         SELECT id, type, order_value, shipping_fee, collected_amount, cod_amount, carrier_cod FROM orders`,
      `UPDATE orders SET collected_amount = collected_amount - shipping_fee,
         cod_amount = collected_amount - shipping_fee, shipping_fee = 0 WHERE ${feeInCollected}`,
      "UPDATE orders SET shipping_fee = 0 WHERE shipping_fee > 0 AND (type = 'deliver_exchange' OR collected_amount = 0)",
    ], 'write');
  } catch (e) {
    // الكل بيرجع زي ما كان وبنحاول تاني في التشغيل الجاي (أو نسخة تانية من السيرفر سبقتنا)
    console.error('removeShippingFees:', e && e.message);
  }
}

// تعبئة المنتجات من ملف الـseed أول مرة فقط (لو الجدول فاضي)
export async function seedProducts() {
  const count = Number((await get('SELECT COUNT(*) AS c FROM products')).c);
  if (count > 0) return;
  const data = productsSeed;
  if (!data) return;
  const ts = now();
  for (const [category, items] of Object.entries(data)) {
    for (const it of items) {
      const prices = Array.isArray(it.prices) ? it.prices : [];
      const price = prices.length ? prices[prices.length - 1] : 0;
      const old_price = prices.length > 1 ? prices[0] : null;
      try {
        await run(
          `INSERT INTO products (slug, name, image, category, price, old_price, active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
          [it.slug || null, it.name, it.image || null, category, price, old_price, ts],
        );
      } catch { /* تجاهل المكرر */ }
    }
  }
  console.log('✅ تم تعبئة المنتجات');
}
