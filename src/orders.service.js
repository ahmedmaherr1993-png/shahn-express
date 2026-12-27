import crypto from 'node:crypto';
import { get, all, run, now } from './db.js';

// كود تتبّع فريد وسهل القراءة: SX + 6 أرقام
export async function genCode() {
  for (let i = 0; i < 20; i++) {
    const n = crypto.randomInt(100000, 999999);
    const code = `SX${n}`;
    const exists = await get('SELECT 1 AS x FROM orders WHERE code = ?', [code]);
    if (!exists) return code;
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
