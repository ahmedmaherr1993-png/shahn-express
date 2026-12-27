import express from 'express';
import { get, all } from '../db.js';
import { ah } from '../util.js';
import { authenticate } from '../auth.js';
import { createOrder, getEvents, getItems } from '../orders.service.js';
import { STATUS_LABELS } from '../constants.js';

export const ordersRouter = express.Router();
export const trackRouter = express.Router();

// ====== إنشاء طلب بالمنتجات (العميل) ======
ordersRouter.post('/', authenticate, ah(async (req, res) => {
  const b = req.body || {};
  const recipient_name = (b.recipient_name || req.user.name || '').trim();
  const recipient_phone = (b.recipient_phone || req.user.phone || '').trim();
  const address = (b.address || b.dropoff_address || '').trim();
  if (!recipient_phone) return res.status(400).json({ error: 'رقم الموبايل مطلوب' });
  if (!address) return res.status(400).json({ error: 'عنوان التوصيل مطلوب' });

  try {
    const { orderId } = await createOrder({
      customerId: req.user.id,
      items: b.items,
      recipient_name,
      recipient_phone,
      city: (b.city || '').trim(),
      address,
      payment_type: b.payment_type,
      notes: (b.notes || '').trim(),
    });
    const order = await get('SELECT * FROM orders WHERE id = ?', [orderId]);
    res.status(201).json({ order: { ...order, items: await getItems(orderId), events: await getEvents(orderId) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'تعذّر إنشاء الطلب' });
  }
}));

// ====== طلباتي ======
ordersRouter.get('/', authenticate, ah(async (req, res) => {
  const orders = await all('SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC', [req.user.id]);
  res.json({ orders });
}));

// ====== تفاصيل طلب من طلباتي ======
ordersRouter.get('/:id', authenticate, ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE id = ? AND customer_id = ?', [
    Number(req.params.id), req.user.id,
  ]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  res.json({ order: { ...order, items: await getItems(order.id), events: await getEvents(order.id) } });
}));

// ====== تتبّع عام بالكود ======
trackRouter.get('/:code', ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE code = ?', [
    (req.params.code || '').trim().toUpperCase(),
  ]);
  if (!order) return res.status(404).json({ error: 'مفيش شحنة بالكود ده' });
  const events = await getEvents(order.id);
  res.json({
    track: {
      code: order.code,
      status: order.status,
      status_label: STATUS_LABELS[order.status] || order.status,
      city: order.city,
      recipient_name: order.recipient_name,
      carrier_ref: order.carrier_ref,
      created_at: order.created_at,
      updated_at: order.updated_at,
      items: await getItems(order.id),
      events: events.map((e) => ({
        status: e.status,
        status_label: STATUS_LABELS[e.status] || e.status,
        note: e.note,
        created_at: e.created_at,
      })),
    },
  });
}));
