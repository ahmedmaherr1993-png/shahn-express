import express from 'express';
import { get, all } from '../db.js';
import { ah } from '../util.js';
import { authenticate } from '../auth.js';
import { createShipment, getEvents, merchantBalance, shipOrder } from '../orders.service.js';
import { getShippingProvider } from '../shipping/index.js';
import { buildMerchantStatement } from '../statement.js';
import { STATUS_LABELS } from '../constants.js';

function sendXlsx(res, filename, buffer) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(Buffer.from(buffer));
}

export const ordersRouter = express.Router();
export const trackRouter = express.Router();

// إنشاء شحنة (التاجر)
ordersRouter.post('/', authenticate, ah(async (req, res) => {
  const b = req.body || {};
  try {
    const { id, code } = await createShipment({
      merchantId: req.user.id,
      type: b.type,
      recipient_name: b.recipient_name,
      recipient_phone: b.recipient_phone,
      governorate: b.governorate,
      city: b.city,
      area: b.area,
      address: b.address,
      order_value: b.order_value,
      replacement_value: b.replacement_value,
      notes: b.notes,
    });
    // إرسال تلقائي لـ J&T عشان نجيب رقم البوليصة ويبقى هو كود الشحنة
    let shipWarning = null;
    try { await shipOrder(id); } catch (e) { shipWarning = e.message; }
    const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
    res.status(201).json({ order: { ...order, events: await getEvents(id) }, code, shipWarning });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'تعذّر إنشاء الشحنة' });
  }
}));

// شحناتي
ordersRouter.get('/', authenticate, ah(async (req, res) => {
  const orders = await all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', [req.user.id]);
  res.json({ orders });
}));

// ملخّص فلوسي
ordersRouter.get('/balance', authenticate, ah(async (req, res) => {
  res.json({ balance: await merchantBalance(req.user.id) });
}));

// كشف حسابي (Excel)
ordersRouter.get('/statement', authenticate, ah(async (req, res) => {
  const { buffer, filename } = await buildMerchantStatement(req.user.id);
  sendXlsx(res, filename, buffer);
}));

// طباعة بوليصة J&T للشحنة (PDF)
ordersRouter.get('/:id/waybill', authenticate, ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE id = ? AND customer_id = ?', [Number(req.params.id), req.user.id]);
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

// تفاصيل شحنة من شحناتي
ordersRouter.get('/:id', authenticate, ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE id = ? AND customer_id = ?', [Number(req.params.id), req.user.id]);
  if (!order) return res.status(404).json({ error: 'الشحنة غير موجودة' });
  res.json({ order: { ...order, events: await getEvents(order.id) } });
}));

// تتبّع عام بالكود
trackRouter.get('/:code', ah(async (req, res) => {
  const key = (req.params.code || '').trim().toUpperCase();
  const order = await get('SELECT * FROM orders WHERE UPPER(code) = ? OR UPPER(carrier_ref) = ?', [key, key]);
  if (!order) return res.status(404).json({ error: 'مفيش شحنة بالكود ده' });
  const events = await getEvents(order.id);
  res.json({
    track: {
      code: order.code, status: order.status, status_label: STATUS_LABELS[order.status] || order.status,
      governorate: order.governorate, recipient_name: order.recipient_name,
      courier: order.courier, carrier_ref: order.carrier_ref,
      created_at: order.created_at, updated_at: order.updated_at,
      events: events.map((e) => ({ status: e.status, status_label: STATUS_LABELS[e.status] || e.status, note: e.note, created_at: e.created_at })),
    },
  });
}));
