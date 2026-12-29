import crypto from 'node:crypto';
import { get, all, run, lastId, now } from './db.js';
import { SHIPMENT_TYPE_KEYS, DEFAULT_SHIPPING_FEE, computeCollected } from './constants.js';

const existsCode = 'SELECT 1 AS x FROM orders WHERE code = ?';

export async function genCode() {
  for (let i = 0; i < 20; i++) {
    const n = crypto.randomInt(100000, 999999);
    const code = `VL${n}`;
    if (!(await get(existsCode, [code]))) return code;
  }
  return `VL${Date.now().toString().slice(-8)}`;
}

export async function addEvent(orderId, status, note = null) {
  await run('INSERT INTO order_events (order_id, status, note, created_at) VALUES (?, ?, ?, ?)', [orderId, status, note, now()]);
}
export async function getEvents(orderId) {
  return all('SELECT status, note, created_at FROM order_events WHERE order_id = ? ORDER BY id ASC', [orderId]);
}

// رسوم الشحن لمحافظة (من جدول التسعير، وإلا الافتراضي)
export async function govFee(governorate) {
  if (!governorate) return DEFAULT_SHIPPING_FEE;
  const r = await get('SELECT fee FROM governorate_pricing WHERE governorate = ?', [governorate]);
  return r ? Number(r.fee) : DEFAULT_SHIPPING_FEE;
}

// إنشاء شحنة (يستخدمه التاجر والإدارة)
export async function createShipment({
  merchantId, type, recipient_name, recipient_phone, governorate, city, area, address,
  order_value, replacement_value, notes,
}) {
  const t = SHIPMENT_TYPE_KEYS.includes(type) ? type : 'collect_deliver';
  if (!recipient_phone || !String(recipient_phone).trim()) { const e = new Error('رقم موبايل المستلم مطلوب'); e.status = 400; throw e; }
  if (!address || !String(address).trim()) { const e = new Error('عنوان المستلم مطلوب'); e.status = 400; throw e; }

  const shipping_fee = await govFee(governorate);
  const ov = Number(order_value) || 0;
  const rv = Number(replacement_value) || 0;
  const collected = computeCollected(t, ov, rv, shipping_fee);
  const code = await genCode();
  const ts = now();

  const info = await run(
    `INSERT INTO orders
       (code, customer_id, recipient_name, recipient_phone, city, area, governorate,
        pickup_address, dropoff_address, type, order_value, replacement_value,
        shipping_fee, collected_amount, cod_amount, payment_type, notes,
        status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'cod', ?, 'new', ?, ?)`,
    [
      code, merchantId, (recipient_name || '').trim(), String(recipient_phone).trim(),
      (city || governorate || '').trim() || null, (area || '').trim() || null, governorate || null,
      'VOLTR', String(address).trim(), t, ov, rv,
      shipping_fee, collected, collected, (notes || '').trim() || null, ts, ts,
    ],
  );
  const id = lastId(info);
  await addEvent(id, 'new', 'تم إنشاء الشحنة');
  return { id, code, shipping_fee, collected };
}

// ملخّص فلوس التاجر (التسوية): المحصّل − الشحن − المرتجعات − المحوّل
export async function merchantBalance(merchantId) {
  const delivered = await get(
    `SELECT COALESCE(SUM(collected_amount),0) AS collected, COALESCE(SUM(shipping_fee),0) AS shipping, COUNT(*) AS cnt
     FROM orders WHERE customer_id = ? AND status = 'delivered'`, [merchantId]);
  const returns = await get(
    "SELECT COUNT(*) AS cnt FROM orders WHERE customer_id = ? AND status = 'returned'", [merchantId]);
  const transferred = await get(
    'SELECT COALESCE(SUM(amount),0) AS s FROM merchant_transfers WHERE merchant_id = ?', [merchantId]);
  const RETURN_FEE = 90;
  const collected = Number(delivered.collected);
  const shipping = Number(delivered.shipping);
  const returnCount = Number(returns.cnt);
  const returnFees = returnCount * RETURN_FEE;
  const transferredAmt = Number(transferred.s);
  const net = collected - shipping - returnFees - transferredAmt;
  return {
    delivered_count: Number(delivered.cnt),
    collected, shipping_total: shipping,
    returns_count: returnCount, return_fees: returnFees,
    transferred: transferredAmt,
    net_balance: net,
  };
}
