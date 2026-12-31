import crypto from 'node:crypto';
import { get, all, run, lastId, now } from './db.js';
import { SHIPMENT_TYPE_KEYS, STATUS_KEYS, STATUS_LABELS, DEFAULT_SHIPPING_FEE, computeCollected, isEgMobile, normalizePhone, PHONE_HINT } from './constants.js';
import { getShippingProvider } from './shipping/index.js';

// إرسال الشحنة لشركة الشحن وتخزين رقم البوليصة (carrier_ref). يُستخدم عند الإنشاء وعند زر الإرسال.
export async function shipOrder(orderId) {
  const order = await get(
    `SELECT o.*, u.brand_name, u.name AS customer_name, u.phone AS customer_phone,
            u.pickup_prov, u.pickup_city, u.pickup_area, u.pickup_street
     FROM orders o JOIN users u ON u.id = o.customer_id WHERE o.id = ?`, [orderId]);
  if (!order) { const e = new Error('الشحنة غير موجودة'); e.status = 404; throw e; }
  if (order.carrier_ref) return { carrierRef: order.carrier_ref, already: true };
  const provider = getShippingProvider();
  const result = await provider.createShipment(order);
  const status = result.status || 'registered';
  await run('UPDATE orders SET carrier_ref = ?, carrier_name = ?, status = ?, updated_at = ? WHERE id = ?',
    [result.carrierRef, result.carrierName || null, status, now(), orderId]);
  await addEvent(orderId, status, `تم التسجيل في الشحن — رقم: ${result.carrierRef}`);
  return result;
}

// تعديل مبلغ الأوردر (التحصيل). لو الشحنة متسجّلة في J&T، يحدّثها عندهم أولًا
// (J&T تسمح بالتعديل فقط قبل استلام المندوب للشحنة).
export async function editOrderAmount(orderId, orderValue) {
  const order = await get(
    `SELECT o.*, u.brand_name, u.name AS customer_name, u.phone AS customer_phone,
            u.pickup_prov, u.pickup_city, u.pickup_area, u.pickup_street
     FROM orders o JOIN users u ON u.id = o.customer_id WHERE o.id = ?`, [orderId]);
  if (!order) { const e = new Error('الشحنة غير موجودة'); e.status = 404; throw e; }
  if (['cancelled', 'delivered', 'returned'].includes(order.status)) {
    const e = new Error('مش ممكن تعديل الشحنة في حالتها الحالية'); e.status = 400; throw e;
  }
  const ov = Number(orderValue);
  if (!Number.isFinite(ov) || ov < 0) { const e = new Error('المبلغ غير صحيح'); e.status = 400; throw e; }
  const collected = computeCollected(order.type, ov, order.replacement_value, order.shipping_fee);
  // لو متسجّلة في شركة الشحن، نعدّلها عندهم الأول (يفشل لو اتستلمت)
  if (order.carrier_ref) {
    const provider = getShippingProvider();
    if (provider.modify) await provider.modify({ ...order, order_value: ov });
  }
  await run('UPDATE orders SET order_value = ?, collected_amount = ?, cod_amount = ?, updated_at = ? WHERE id = ?',
    [ov, collected, collected, now(), orderId]);
  await addEvent(orderId, order.status, `تم تعديل مبلغ التحصيل إلى ${collected}`);
  return order;
}

// مزامنة حالات الشحنات مع شركة الشحن (سحب التتبّع وتحديث الحالة للأمام فقط)
export async function syncOrderStatuses() {
  const provider = getShippingProvider();
  if (!provider.getStatus) return { checked: 0, updated: 0 };
  const rows = await all(
    "SELECT id, code, carrier_ref, status, courier, type, order_value, replacement_value, shipping_fee FROM orders WHERE carrier_ref IS NOT NULL AND status NOT IN ('delivered','cancelled','returned')");
  let updated = 0;
  for (const o of rows) {
    try {
      const r = await provider.getStatus(o.carrier_ref);
      if (!r) continue;
      const sets = []; const params = [];
      let statusChanged = false; let amountChanged = false; let newCollected = null;
      if (r.status && STATUS_KEYS.indexOf(r.status) > STATUS_KEYS.indexOf(o.status)) {
        sets.push('status = ?'); params.push(r.status); statusChanged = true;
      }
      // اسم ورقم المندوب الحقيقي من تتبّع J&T
      if (r.courierName && r.courierName !== o.courier) {
        sets.push('courier = ?'); params.push(r.courierName);
        sets.push('courier_phone = ?'); params.push(r.courierPhone || null);
      }
      // مزامنة مبلغ التحصيل لو اتعدّل على موقع J&T (لشحنات التحصيل فقط)
      if (o.type === 'collect_deliver' && provider.getRemoteAmount) {
        const remote = await provider.getRemoteAmount(o.code);
        if (remote != null && Number(remote) !== Number(o.order_value)) {
          newCollected = computeCollected(o.type, remote, o.replacement_value, o.shipping_fee);
          sets.push('order_value = ?'); params.push(remote);
          sets.push('collected_amount = ?'); params.push(newCollected);
          sets.push('cod_amount = ?'); params.push(newCollected);
          amountChanged = true;
        }
      }
      if (!sets.length) continue;
      sets.push('updated_at = ?'); params.push(now()); params.push(o.id);
      await run('UPDATE orders SET ' + sets.join(', ') + ' WHERE id = ?', params);
      if (statusChanged) {
        await addEvent(o.id, r.status,
          'تحديث من J&T: ' + (STATUS_LABELS[r.status] || r.status) + (r.lastDesc ? ' — ' + String(r.lastDesc).slice(0, 120) : ''));
      }
      if (amountChanged) await addEvent(o.id, o.status, 'تم تحديث مبلغ التحصيل من J&T إلى ' + newCollected);
      updated += 1;
    } catch (e) { /* نتجاهل خطأ شحنة واحدة ونكمّل */ }
  }
  return { checked: rows.length, updated };
}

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
  const phone = normalizePhone(recipient_phone);
  if (!isEgMobile(phone)) { const e = new Error('رقم موبايل المستلم غير صحيح — ' + PHONE_HINT); e.status = 400; throw e; }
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
      code, merchantId, (recipient_name || '').trim(), phone,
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
