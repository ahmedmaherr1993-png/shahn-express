import express from 'express';
import { get, all, run, lastId, now } from '../db.js';
import { ah } from '../util.js';
import { authenticate } from '../auth.js';
import { genCode, addEvent, getEvents } from '../orders.service.js';
import { PAYMENT_KEYS, STATUS_LABELS } from '../constants.js';

export const ordersRouter = express.Router();
export const trackRouter = express.Router();

// ====== إنشاء طلب ======
ordersRouter.post('/', authenticate, ah(async (req, res) => {
  const b = req.body || {};
  const recipient_name = (b.recipient_name || '').trim();
  const recipient_phone = (b.recipient_phone || '').trim();
  const pickup_address = (b.pickup_address || '').trim();
  const dropoff_address = (b.dropoff_address || '').trim();

  if (!recipient_name) return res.status(400).json({ error: 'اسم المستلم مطلوب' });
  if (!recipient_phone) return res.status(400).json({ error: 'موبايل المستلم مطلوب' });
  if (!pickup_address) return res.status(400).json({ error: 'عنوان الاستلام مطلوب' });
  if (!dropoff_address) return res.status(400).json({ error: 'عنوان التسليم مطلوب' });

  const payment_type = PAYMENT_KEYS.includes(b.payment_type) ? b.payment_type : 'cod';
  const cod_amount = Number(b.cod_amount) || 0;
  const wRaw = b.weight === '' || b.weight == null ? null : Number(b.weight);
  const weight = Number.isFinite(wRaw) ? wRaw : null;
  const code = await genCode();
  const ts = now();

  const info = await run(
    `INSERT INTO orders
       (code, customer_id, recipient_name, recipient_phone, city,
        pickup_address, dropoff_address, package_desc, weight,
        cod_amount, payment_type, notes, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'new', ?, ?)`,
    [
      code, req.user.id, recipient_name, recipient_phone,
      (b.city || '').trim() || null, pickup_address, dropoff_address,
      (b.package_desc || '').trim() || null, weight, cod_amount, payment_type,
      (b.notes || '').trim() || null, ts, ts,
    ],
  );
  const id = lastId(info);
  await addEvent(id, 'new', 'تم إنشاء الطلب');
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  res.status(201).json({ order: { ...order, events: await getEvents(id) } });
}));

// ====== طلباتي ======
ordersRouter.get('/', authenticate, ah(async (req, res) => {
  const orders = await all(
    'SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC',
    [req.user.id],
  );
  res.json({ orders });
}));

// ====== تفاصيل طلب من طلباتي ======
ordersRouter.get('/:id', authenticate, ah(async (req, res) => {
  const order = await get('SELECT * FROM orders WHERE id = ? AND customer_id = ?', [
    Number(req.params.id), req.user.id,
  ]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  res.json({ order: { ...order, events: await getEvents(order.id) } });
}));

// ====== تتبّع عام بالكود (من غير تسجيل دخول) ======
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
      events: events.map((e) => ({
        status: e.status,
        status_label: STATUS_LABELS[e.status] || e.status,
        note: e.note,
        created_at: e.created_at,
      })),
    },
  });
}));
