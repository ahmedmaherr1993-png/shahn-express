import crypto from 'node:crypto';
import { get, all, run, lastId, now } from './db.js';
import { PAYMENT_KEYS } from './constants.js';

const existsCode = 'SELECT 1 AS x FROM orders WHERE code = ?';

// كود تتبّع فريد وسهل القراءة: SX + 6 أرقام
export async function genCode() {
  for (let i = 0; i < 20; i++) {
    const n = crypto.randomInt(100000, 999999);
    const code = `SX${n}`;
    if (!(await get(existsCode, [code]))) return code;
  }
  return `SX${Date.now().toString().slice(-8)}`;
}

export async function addEvent(orderId, status, note = null) {
  await run(
    'INSERT INTO order_events (order_id, status, note, created_at) VALUES (?, ?, ?, ?)',
    [orderId, status, note, now()],
  );
}

export async function getEvents(orderId) {
  return all(
    'SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id ASC',
    [orderId],
  );
}

export async function getItems(orderId) {
  return all(
    'SELECT product_id, name, price, qty FROM order_items WHERE order_id = ? ORDER BY id ASC',
    [orderId],
  );
}

// إنشاء طلب بالمنتجات (يستخدمه العميل والأدمن)
export async function createOrder({
  customerId, items, recipient_name, recipient_phone, city, address, payment_type, notes,
}) {
  const clean = (items || []).filter((i) => i && i.product_id && Number(i.qty) > 0);
  if (!clean.length) {
    const e = new Error('لازم تختار منتج واحد على الأقل'); e.status = 400; throw e;
  }
  const ids = [...new Set(clean.map((i) => Number(i.product_id)))];
  const ph = ids.map(() => '?').join(',');
  const prods = await all(`SELECT id, name, price FROM products WHERE id IN (${ph}) AND active = 1`, ids);
  const byId = Object.fromEntries(prods.map((p) => [p.id, p]));

  let total = 0;
  const lineItems = [];
  for (const i of clean) {
    const p = byId[Number(i.product_id)];
    if (!p) continue;
    const qty = Math.max(1, Math.min(Number(i.qty), 999));
    total += p.price * qty;
    lineItems.push({ product_id: p.id, name: p.name, price: p.price, qty });
  }
  if (!lineItems.length) {
    const e = new Error('المنتجات المختارة غير متاحة'); e.status = 400; throw e;
  }

  const pay = PAYMENT_KEYS.includes(payment_type) ? payment_type : 'cod';
  const code = await genCode();
  const ts = now();
  const info = await run(
    `INSERT INTO orders
       (code, customer_id, recipient_name, recipient_phone, city,
        pickup_address, dropoff_address, package_desc, cod_amount, payment_type, notes,
        status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
    [
      code, customerId, recipient_name, recipient_phone, city || null,
      'AT PRO NUTRITION', address,
      `${lineItems.length} منتج`, pay === 'cod' ? total : 0, pay, notes || null, ts, ts,
    ],
  );
  const orderId = lastId(info);
  for (const li of lineItems) {
    await run(
      'INSERT INTO order_items (order_id, product_id, name, price, qty) VALUES (?, ?, ?, ?, ?)',
      [orderId, li.product_id, li.name, li.price, li.qty],
    );
  }
  await addEvent(orderId, 'new', 'تم إنشاء الطلب');
  return { orderId, total };
}
