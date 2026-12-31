import crypto from 'node:crypto';
import { get, all, run, lastId, now } from './db.js';
import { SHIPMENT_TYPE_KEYS, STATUS_KEYS, STATUS_LABELS, DEFAULT_SHIPPING_FEE, computeCollected, amountsFromCollected, roundMoney, isEgMobile, normalizePhone, PHONE_HINT } from './constants.js';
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
  const cod = result.codAmount ?? null;
  await run('UPDATE orders SET carrier_ref = ?, carrier_name = ?, status = ?, carrier_cod = ?, carrier_cod_at = ?, updated_at = ? WHERE id = ?',
    [result.carrierRef, result.carrierName || null, status, cod, cod == null ? null : now(), now(), orderId]);
  await addEvent(orderId, status, `تم التسجيل في الشحن — رقم: ${result.carrierRef}`);
  return result;
}

// تعديل مبلغ التحصيل (إجمالي اللي المندوب يحصّله، شامل الشحن). لو الشحنة متسجّلة
// في J&T، يحدّثها عندهم أولًا (J&T تسمح بالتعديل فقط قبل استلام المندوب للشحنة).
export async function editOrderAmount(orderId, collectedAmount) {
  const order = await get(
    `SELECT o.*, u.brand_name, u.name AS customer_name, u.phone AS customer_phone,
            u.pickup_prov, u.pickup_city, u.pickup_area, u.pickup_street
     FROM orders o JOIN users u ON u.id = o.customer_id WHERE o.id = ?`, [orderId]);
  if (!order) { const e = new Error('الشحنة غير موجودة'); e.status = 404; throw e; }
  if (['cancelled', 'delivered', 'returned'].includes(order.status)) {
    const e = new Error('مش ممكن تعديل الشحنة في حالتها الحالية'); e.status = 400; throw e;
  }
  const total = parseAmount(collectedAmount);
  const amounts = amountsFromCollected(order, total);
  // لو متسجّلة في شركة الشحن، نعدّلها عندهم الأول (يفشل لو اتستلمت)
  const patch = { ...amounts };
  if (order.carrier_ref) {
    const provider = getShippingProvider();
    if (provider.modify) {
      await provider.modify({ ...order, ...amounts });
      patch.carrier_cod = total; patch.carrier_cod_at = now();
    }
  }
  await updateOrder(orderId, patch);
  await addEvent(orderId, order.status, `تم تعديل مبلغ التحصيل من ${order.collected_amount} إلى ${total}`);
  return order;
}

// بعد ما الإدارة تعدّل المبلغ على موقع J&T: نقراه منهم، ونحدّث حساباتنا بس لو طابق المطلوب
export async function confirmCarrierAmount(orderId, expectedAmount) {
  const order = await get('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!order) { const e = new Error('الشحنة غير موجودة'); e.status = 404; throw e; }
  const provider = getShippingProvider();
  if (!order.carrier_ref || !provider.getRemoteAmount || ['cancelled', 'delivered', 'returned'].includes(order.status)) {
    const e = new Error('مش ممكن تعديل الشحنة في حالتها الحالية'); e.status = 400; throw e;
  }
  const total = parseAmount(expectedAmount);
  const remote = await provider.getRemoteAmount(order.code);
  if (!remote) { const e = new Error('تعذّر قراءة المبلغ من J&T دلوقتي — جرّب تاني'); e.status = 502; throw e; }
  const amount = remote.amount ?? 0;
  if (amount !== total) return { matched: false, amount };
  if (Number(order.collected_amount) !== total || order.carrier_cod == null || Number(order.carrier_cod) !== total) {
    await updateOrder(orderId, { ...amountsFromCollected(order, total), carrier_cod: total });
    await addEvent(orderId, order.status, `تم تأكيد مبلغ التحصيل من J&T: ${total} (كان ${order.collected_amount})`);
  }
  return { matched: true, amount };
}

function parseAmount(v) {
  const n = v === '' || v == null ? NaN : Number(v);
  if (!Number.isFinite(n) || n < 0) { const e = new Error('المبلغ غير صحيح'); e.status = 400; throw e; }
  return roundMoney(n);
}

// تحديث أعمدة شحنة (أسماء الأعمدة من الكود بس، مش من المستخدم)
async function updateOrder(id, patch) {
  const cols = Object.keys(patch);
  await run(`UPDATE orders SET ${cols.map((c) => c + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`,
    [...cols.map((c) => patch[c]), now(), id]);
}

// بعد ما نبعت مبلغ لـ J&T، القراءة منهم ممكن ترجّع القديم للحظات — نستنى قبل ما نصدّقها
const CARRIER_SETTLE_MS = 2 * 60 * 1000;

// يقارن المبلغ المقروء من J&T بآخر مبلغ نعرفه عندهم، ويرجّع التعديل المطلوب (أو null)
function amountPatch(o, remote) {
  if (!remote) return null;
  if (o.carrier_cod_at && Date.now() - Date.parse(o.carrier_cod_at) < CARRIER_SETTLE_MS) return null;
  // الشحنات القديمة (قبل عمود carrier_cod): كان بيتبعت قيمة الأوردر من غير الشحن، ولباقي الأنواع ولا حاجة
  const known = o.carrier_cod != null ? Number(o.carrier_cod)
    : (o.type === 'collect_deliver' ? Number(o.order_value) || 0 : 0);
  if (remote.amount == null && known !== 0) return null; // رد ناقص — ما نصفّرش مبلغ بسببه
  const amount = remote.amount ?? 0;
  // نفس اللي بعتناه: نسجّله بس من غير ما نلمس الحسابات
  if (amount === known) return o.carrier_cod == null ? { carrier_cod: amount } : null;
  // اتغيّر على موقع J&T: ده الإجمالي اللي المندوب هيحصّله
  return { ...amountsFromCollected(o, amount), carrier_cod: amount };
}

// مزامنة حالات الشحنات مع شركة الشحن (سحب التتبّع وتحديث الحالة للأمام فقط)
export async function syncOrderStatuses() {
  const provider = getShippingProvider();
  if (!provider.getStatus) return { checked: 0, updated: 0 };
  const rows = await all(
    "SELECT id, code, carrier_ref, status, courier, type, order_value, replacement_value, shipping_fee, collected_amount, carrier_cod, carrier_cod_at FROM orders WHERE carrier_ref IS NOT NULL AND status NOT IN ('delivered','cancelled','returned')");
  let updated = 0;
  for (const o of rows) {
    try {
      const r = (await provider.getStatus(o.carrier_ref)) || {};
      const patch = {};
      const statusChanged = Boolean(r.status) && STATUS_KEYS.indexOf(r.status) > STATUS_KEYS.indexOf(o.status);
      if (statusChanged) patch.status = r.status;
      // اسم ورقم المندوب الحقيقي من تتبّع J&T
      if (r.courierName && r.courierName !== o.courier) {
        patch.courier = r.courierName; patch.courier_phone = r.courierPhone || null;
      }
      // مزامنة مبلغ التحصيل لو اتعدّل على موقع J&T
      if (provider.getRemoteAmount) Object.assign(patch, amountPatch(o, await provider.getRemoteAmount(o.code)));
      if (!Object.keys(patch).length) continue;
      await updateOrder(o.id, patch);
      if (statusChanged) {
        await addEvent(o.id, r.status,
          'تحديث من J&T: ' + (STATUS_LABELS[r.status] || r.status) + (r.lastDesc ? ' — ' + String(r.lastDesc).slice(0, 120) : ''));
      }
      if ('collected_amount' in patch) {
        await addEvent(o.id, patch.status || o.status, `تم تحديث مبلغ التحصيل من J&T إلى ${patch.collected_amount}`);
      }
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
