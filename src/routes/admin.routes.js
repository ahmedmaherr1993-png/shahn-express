import express from 'express';
import { get, all, run, lastId, now } from '../db.js';
import { ah } from '../util.js';
import { authenticate, requireAdmin } from '../auth.js';
import { addEvent, getEvents, createShipment, merchantBalance, shipOrder, editOrderAmount, confirmCarrierAmount, syncOrderStatuses } from '../orders.service.js';
import { buildMerchantStatement } from '../statement.js';
import { STATUS_KEYS, STATUS_LABELS } from '../constants.js';
import { getShippingProvider } from '../shipping/index.js';

export const adminRouter = express.Router();
adminRouter.use(authenticate, requireAdmin);

const ORDER_WITH_MERCHANT = `
  SELECT o.*, u.name AS customer_name, u.phone AS customer_phone, u.brand_name AS brand_name
  FROM orders o JOIN users u ON u.id = o.customer_id WHERE o.id = ?`;
const fullOrder = (id) => get(ORDER_WITH_MERCHANT, [id]);

// ====== إحصائيات ======
adminRouter.get('/stats', ah(async (req, res) => {
  const byStatus = {};
  for (const k of STATUS_KEYS) byStatus[k] = 0;
  for (const row of await all('SELECT status, COUNT(*) AS c FROM orders GROUP BY status')) byStatus[row.status] = Number(row.c);
  const total = Number((await get('SELECT COUNT(*) AS c FROM orders')).c);
  const merchants = Number((await get("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'")).c);
  const collected = Number((await get("SELECT COALESCE(SUM(collected_amount),0) AS s FROM orders WHERE status='delivered'")).s);
  const pending = Number((await get("SELECT COALESCE(SUM(collected_amount),0) AS s FROM orders WHERE status NOT IN ('delivered','cancelled','returned')")).s);
  res.json({ total, merchants, collected, pending, by_status: byStatus });
}));

// ====== الشحنات ======
// مزامنة الحالات مع شركة الشحن (سحب التتبّع)
adminRouter.post('/orders/sync-status', ah(async (req, res) => {
  const r = await syncOrderStatuses();
  res.json(r);
}));

adminRouter.get('/orders', ah(async (req, res) => {
  const { status, q } = req.query; const clauses = []; const params = [];
  if (status && STATUS_KEYS.includes(status)) { clauses.push('o.status = ?'); params.push(status); }
  if (q && String(q).trim()) { const l = `%${String(q).trim()}%`; clauses.push('(o.code LIKE ? OR o.recipient_name LIKE ? OR o.recipient_phone LIKE ? OR u.name LIKE ? OR u.brand_name LIKE ?)'); params.push(l, l, l, l, l); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const orders = await all(
    `SELECT o.*, u.name AS customer_name, u.brand_name AS brand_name
     FROM orders o JOIN users u ON u.id = o.customer_id ${where} ORDER BY o.id DESC LIMIT 500`, params);
  res.json({ orders });
}));

adminRouter.get('/orders/:id', ah(async (req, res) => {
  const order = await fullOrder(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'الشحنة غير موجودة' });
  res.json({ order: { ...order, events: await getEvents(order.id) } });
}));

// إنشاء شحنة لتاجر (الإدارة)
adminRouter.post('/orders', ah(async (req, res) => {
  const b = req.body || {};
  const merchant = await get("SELECT id FROM users WHERE id = ? AND role = 'customer'", [Number(b.merchant_id)]);
  if (!merchant) return res.status(400).json({ error: 'اختار تاجر صحيح' });
  try {
    const { id } = await createShipment({
      merchantId: merchant.id, type: b.type, recipient_name: b.recipient_name, recipient_phone: b.recipient_phone,
      governorate: b.governorate, city: b.city, area: b.area, address: b.address, order_value: b.order_value, replacement_value: b.replacement_value, notes: b.notes,
    });
    let shipWarning = null;
    try { await shipOrder(id); } catch (e) { shipWarning = e.message; }
    res.status(201).json({ order: { ...(await fullOrder(id)), events: await getEvents(id) }, shipWarning });
  } catch (err) { res.status(err.status || 500).json({ error: err.message || 'تعذّر إنشاء الشحنة' }); }
}));

adminRouter.patch('/orders/:id/status', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الشحنة غير موجودة' });
  const status = req.body.status;
  if (!STATUS_KEYS.includes(status)) return res.status(400).json({ error: 'حالة غير صحيحة' });
  // لو بنلغي شحنة متبعوتة لشركة الشحن، نلغيها عندهم الأول
  if (status === 'cancelled' && order.carrier_ref) {
    const provider = getShippingProvider();
    if (provider.cancel) {
      try { await provider.cancel(order); } catch (e) { return res.status(502).json({ error: 'تعذّر الإلغاء عند شركة الشحن: ' + e.message }); }
    }
  }
  const note = (req.body.note || '').trim() || null;
  await run('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?', [status, now(), id]);
  await addEvent(id, status, note || `تم تغيير الحالة إلى: ${STATUS_LABELS[status]}`);
  res.json({ order: { ...(await fullOrder(id)), events: await getEvents(id) } });
}));

adminRouter.patch('/orders/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الشحنة غير موجودة' });
  const courier = req.body.courier !== undefined ? (req.body.courier || '').trim() || null : order.courier;
  const notes = req.body.notes !== undefined ? (req.body.notes || '').trim() || null : order.notes;
  await run('UPDATE orders SET courier = ?, notes = ?, updated_at = ? WHERE id = ?', [courier, notes, now(), id]);
  res.json({ order: { ...(await fullOrder(id)), events: await getEvents(id) } });
}));

// تعديل مبلغ التحصيل (يحدّث عند شركة الشحن لو الشحنة متسجّلة ولسه ماستلمتش)
adminRouter.patch('/orders/:id/amount', ah(async (req, res) => {
  try {
    // صفحات مفتوحة من قبل التحديث بتبعت order_value (من غير الشحن) — ما نفسّرهوش غلط
    if (req.body.collected_amount === undefined) return res.status(400).json({ error: 'حدّث الصفحة وجرّب تاني' });
    const order = await editOrderAmount(Number(req.params.id), req.body.collected_amount);
    res.json({ order: { ...(await fullOrder(order.id)), events: await getEvents(order.id) } });
  } catch (err) { res.status(err.status || 502).json({ error: err.message || 'تعذّر تعديل المبلغ' }); }
}));

// تأكيد مبلغ اتعدّل على موقع J&T (بعد استلام المندوب)
adminRouter.post('/orders/:id/amount/confirm', ah(async (req, res) => {
  try { res.json(await confirmCarrierAmount(Number(req.params.id), req.body.collected_amount)); }
  catch (err) { res.status(err.status || 502).json({ error: err.message || 'تعذّر التأكد من المبلغ' }); }
}));

// إرسال لشركة الشحن (إعادة محاولة لو الإرسال التلقائي فشل)
adminRouter.post('/orders/:id/ship', ah(async (req, res) => {
  const id = Number(req.params.id);
  try {
    await shipOrder(id);
    res.json({ order: { ...(await fullOrder(id)), events: await getEvents(id) } });
  } catch (err) { res.status(err.status || 502).json({ error: err.message || 'فشل الاتصال بشركة الشحن' }); }
}));

// طباعة بوليصة J&T (PDF)
adminRouter.get('/orders/:id/waybill', ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE id = ?', [Number(req.params.id)]);
  if (!order) return res.status(404).json({ error: 'الشحنة غير موجودة' });
  if (!order.carrier_ref) return res.status(400).json({ error: 'الشحنة لسه ماتبعتتش لشركة الشحن' });
  const provider = getShippingProvider();
  if (!provider.getWaybill) return res.status(400).json({ error: 'طباعة البوليصة غير متاحة' });
  try {
    const { base64 } = await provider.getWaybill(order.carrier_ref);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="JT-${order.carrier_ref}.pdf"`);
    res.send(Buffer.from(base64, 'base64'));
  } catch (e) { res.status(502).json({ error: e.message || 'تعذّر جلب البوليصة' }); }
}));

// طباعة البوالص في ملف PDF واحد. افتراضيًا: الجديدة اللي لسه ماتطبعتش فقط.
// ?all=1 يطبع كل الجاهزة حتى المطبوعة قبل كده.
adminRouter.get('/orders/bulk/waybills', ah(async (req, res) => {
  const all_ = req.query.all === '1';
  const date = (req.query.date || '').trim(); // YYYY-MM-DD؛ فاضي = النهاردة (توقيت مصر +2)
  const params = [];
  let where = "carrier_ref IS NOT NULL AND status NOT IN ('cancelled','delivered','returned')";
  if (date) { where += " AND date(created_at, '+2 hours') = ?"; params.push(date); }
  else { where += " AND date(created_at, '+2 hours') = date('now', '+2 hours')"; }
  if (!all_) where += ' AND printed_at IS NULL';
  const rows = await all('SELECT id, code, carrier_ref FROM orders WHERE ' + where + ' ORDER BY id DESC', params);
  if (!rows.length) {
    return res.status(404).json({ error: all_ ? 'مفيش بوالص في اليوم ده' : 'مفيش بوالص جديدة في اليوم ده — كله اتطبع قبل كده' });
  }
  const provider = getShippingProvider();
  if (!provider.getWaybill) return res.status(400).json({ error: 'طباعة البوليصة غير متاحة' });
  const { PDFDocument } = await import('pdf-lib');
  const merged = await PDFDocument.create();
  const okIds = []; const failed = [];
  for (const o of rows) {
    try {
      const { base64 } = await provider.getWaybill(o.carrier_ref);
      const src = await PDFDocument.load(Buffer.from(base64, 'base64'));
      const pages = await merged.copyPages(src, src.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
      okIds.push(o.id);
    } catch (e) { failed.push(o.code); }
  }
  if (!okIds.length) return res.status(502).json({ error: 'تعذّر جلب أي بوليصة من شركة الشحن' });
  // علّم البوالص اللي اتطبعت عشان ماتتكررش في المرة الجاية
  await run('UPDATE orders SET printed_at = ? WHERE id IN (' + okIds.map(() => '?').join(',') + ')', [now(), ...okIds]);
  const bytes = await merged.save();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="waybills.pdf"');
  res.setHeader('X-Waybills-Count', String(okIds.length));
  res.setHeader('X-Waybills-Failed', String(failed.length));
  res.send(Buffer.from(bytes));
}));

// ====== التجار ======
adminRouter.get('/merchants', ah(async (req, res) => {
  const rows = await all(
    `SELECT u.id, u.name, u.phone, u.email, u.brand_name, u.governorate, u.shipment_nature, u.is_active, u.created_at,
            COUNT(o.id) AS shipments_count
     FROM users u LEFT JOIN orders o ON o.customer_id = u.id
     WHERE u.role = 'customer' GROUP BY u.id ORDER BY u.id DESC`);
  res.json({ merchants: rows.map((m) => ({ ...m, shipments_count: Number(m.shipments_count) })) });
}));

// إيقاف/تفعيل حساب تاجر
adminRouter.patch('/merchants/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const m = await get("SELECT id FROM users WHERE id = ? AND role = 'customer'", [id]);
  if (!m) return res.status(404).json({ error: 'التاجر غير موجود' });
  if (req.body.is_active !== undefined) await run('UPDATE users SET is_active = ? WHERE id = ?', [req.body.is_active ? 1 : 0, id]);
  res.json({ merchant: await get('SELECT id, name, brand_name, is_active FROM users WHERE id = ?', [id]) });
}));

// تسوية فلوس التاجر
adminRouter.get('/merchants/:id/balance', ah(async (req, res) => {
  const id = Number(req.params.id);
  const m = await get("SELECT id, name, brand_name FROM users WHERE id = ? AND role = 'customer'", [id]);
  if (!m) return res.status(404).json({ error: 'التاجر غير موجود' });
  const transfers = await all('SELECT amount, note, created_at FROM merchant_transfers WHERE merchant_id = ? ORDER BY id DESC', [id]);
  res.json({ merchant: m, balance: await merchantBalance(id), transfers });
}));

// كشف حساب التاجر (Excel) — الإدارة تنزّله وتبعته للتاجر
adminRouter.get('/merchants/:id/statement', ah(async (req, res) => {
  const { buffer, filename } = await buildMerchantStatement(Number(req.params.id));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(Buffer.from(buffer));
}));

// تسجيل تحويل فلوس لتاجر
adminRouter.post('/merchants/:id/transfer', ah(async (req, res) => {
  const id = Number(req.params.id);
  const m = await get("SELECT id FROM users WHERE id = ? AND role = 'customer'", [id]);
  if (!m) return res.status(404).json({ error: 'التاجر غير موجود' });
  const amount = Number(req.body.amount) || 0;
  if (amount <= 0) return res.status(400).json({ error: 'المبلغ غير صحيح' });
  await run('INSERT INTO merchant_transfers (merchant_id, amount, note, created_at) VALUES (?, ?, ?, ?)', [id, amount, (req.body.note || '').trim() || null, now()]);
  res.json({ balance: await merchantBalance(id) });
}));

// ====== تسعير المحافظات ======
adminRouter.get('/pricing', ah(async (req, res) => {
  res.json({ pricing: await all('SELECT governorate, fee FROM governorate_pricing ORDER BY governorate') });
}));
adminRouter.post('/pricing', ah(async (req, res) => {
  const gov = (req.body.governorate || '').trim();
  const fee = Number(req.body.fee);
  if (!gov) return res.status(400).json({ error: 'المحافظة مطلوبة' });
  if (!Number.isFinite(fee) || fee < 0) return res.status(400).json({ error: 'السعر غير صحيح' });
  const ex = await get('SELECT id FROM governorate_pricing WHERE governorate = ?', [gov]);
  if (ex) await run('UPDATE governorate_pricing SET fee = ? WHERE id = ?', [fee, ex.id]);
  else await run('INSERT INTO governorate_pricing (governorate, fee, created_at) VALUES (?, ?, ?)', [gov, fee, now()]);
  res.json({ pricing: await all('SELECT governorate, fee FROM governorate_pricing ORDER BY governorate') });
}));
