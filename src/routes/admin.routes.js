import express from 'express';
import crypto from 'node:crypto';
import { get, all, run, lastId, now } from '../db.js';
import { ah } from '../util.js';
import { authenticate, requireAdmin, hashPassword } from '../auth.js';
import { addEvent, getEvents, getItems, createOrder } from '../orders.service.js';
import { STATUS_KEYS, STATUS_LABELS } from '../constants.js';
import { getShippingProvider } from '../shipping/index.js';

export const adminRouter = express.Router();
adminRouter.use(authenticate, requireAdmin);

const ORDER_WITH_CUSTOMER = `
  SELECT o.*, u.name AS customer_name, u.phone AS customer_phone, u.email AS customer_email
  FROM orders o JOIN users u ON u.id = o.customer_id
  WHERE o.id = ?`;

const fullOrder = (id) => get(ORDER_WITH_CUSTOMER, [id]);

// ====== إحصائيات ======
adminRouter.get('/stats', ah(async (req, res) => {
  const byStatus = {};
  for (const k of STATUS_KEYS) byStatus[k] = 0;
  for (const row of await all('SELECT status, COUNT(*) AS c FROM orders GROUP BY status')) {
    byStatus[row.status] = Number(row.c);
  }
  const total = Number((await get('SELECT COUNT(*) AS c FROM orders')).c);
  const customers = Number((await get("SELECT COUNT(*) AS c FROM users WHERE role = 'customer'")).c);
  const products = Number((await get('SELECT COUNT(*) AS c FROM products').catch(() => ({ c: 0 }))).c);
  const codPending = Number((await get(
    "SELECT COALESCE(SUM(cod_amount),0) AS s FROM orders WHERE payment_type='cod' AND status NOT IN ('delivered','cancelled','returned')",
  )).s);
  res.json({ total, customers, products, cod_pending: codPending, by_status: byStatus });
}));

// ====== كل الطلبات ======
adminRouter.get('/orders', ah(async (req, res) => {
  const { status, q } = req.query;
  const clauses = []; const params = [];
  if (status && STATUS_KEYS.includes(status)) { clauses.push('o.status = ?'); params.push(status); }
  if (q && String(q).trim()) {
    const like = `%${String(q).trim()}%`;
    clauses.push('(o.code LIKE ? OR o.recipient_name LIKE ? OR o.recipient_phone LIKE ? OR u.name LIKE ?)');
    params.push(like, like, like, like);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const orders = await all(
    `SELECT o.*, u.name AS customer_name, u.phone AS customer_phone
     FROM orders o JOIN users u ON u.id = o.customer_id
     ${where} ORDER BY o.id DESC LIMIT 500`,
    params,
  );
  res.json({ orders });
}));

// ====== تفاصيل طلب ======
adminRouter.get('/orders/:id', ah(async (req, res) => {
  const order = await fullOrder(Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  res.json({ order: { ...order, items: await getItems(order.id), events: await getEvents(order.id) } });
}));

// ====== إنشاء طلب لعميل (الأدمن) — عميل مسجّل أو اسم مكتوب ======
adminRouter.post('/orders', ah(async (req, res) => {
  const b = req.body || {};
  const address = (b.address || '').trim();
  if (!address) return res.status(400).json({ error: 'عنوان التوصيل مطلوب' });

  let customerId; let recipient_name; let recipient_phone;
  const existing = b.customer_id
    ? await get("SELECT id, name, phone FROM users WHERE id = ? AND role = 'customer'", [Number(b.customer_id)])
    : null;

  if (existing) {
    customerId = existing.id;
    recipient_name = (b.recipient_name || existing.name || '').trim();
    recipient_phone = (b.recipient_phone || existing.phone || '').trim();
  } else {
    const cname = (b.customer_name || b.recipient_name || '').trim();
    if (!cname) return res.status(400).json({ error: 'اختار عميل مسجّل أو اكتب اسم العميل' });
    const cphone = (b.customer_phone || b.recipient_phone || '').trim();
    // عميل غير مسجّل: ننشئ له سجل سريع (بدون إمكانية دخول)
    const email = `guest_${Date.now()}_${crypto.randomInt(1000, 9999)}@atpro.local`;
    const info = await run(
      `INSERT INTO users (role, name, phone, email, password_hash, created_at)
       VALUES ('customer', ?, ?, ?, ?, ?)`,
      [cname, cphone || null, email, hashPassword(crypto.randomBytes(16).toString('hex')), now()],
    );
    customerId = lastId(info);
    recipient_name = cname;
    recipient_phone = cphone;
  }

  try {
    const { orderId } = await createOrder({
      customerId, items: b.items, recipient_name, recipient_phone,
      city: (b.city || '').trim(), address, payment_type: b.payment_type, notes: (b.notes || '').trim(),
    });
    res.status(201).json({ order: { ...(await fullOrder(orderId)), items: await getItems(orderId), events: await getEvents(orderId) } });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || 'تعذّر إنشاء الطلب' });
  }
}));

// ====== تحديث الحالة ======
adminRouter.patch('/orders/:id/status', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  const status = req.body.status;
  if (!STATUS_KEYS.includes(status)) return res.status(400).json({ error: 'حالة غير صحيحة' });
  const note = (req.body.note || '').trim() || null;
  await run('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?', [status, now(), id]);
  await addEvent(id, status, note || `تم تغيير الحالة إلى: ${STATUS_LABELS[status]}`);
  res.json({ order: { ...(await fullOrder(id)), items: await getItems(id), events: await getEvents(id) } });
}));

// ====== تعديل المندوب / ملاحظات ======
adminRouter.patch('/orders/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  const courier = req.body.courier !== undefined ? (req.body.courier || '').trim() || null : order.courier;
  const notes = req.body.notes !== undefined ? (req.body.notes || '').trim() || null : order.notes;
  await run('UPDATE orders SET courier = ?, notes = ?, updated_at = ? WHERE id = ?', [courier, notes, now(), id]);
  res.json({ order: { ...(await fullOrder(id)), items: await getItems(id), events: await getEvents(id) } });
}));

// ====== إرسال لشركة الشحن ======
adminRouter.post('/orders/:id/ship', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  if (order.carrier_ref) return res.status(409).json({ error: 'الطلب متسجّل بالشحن قبل كده' });
  const provider = getShippingProvider();
  try {
    const result = await provider.createShipment(order);
    const status = STATUS_KEYS.includes(result.status) ? result.status : 'registered';
    await run('UPDATE orders SET carrier_ref = ?, carrier_name = ?, status = ?, updated_at = ? WHERE id = ?',
      [result.carrierRef, result.carrierName || provider.label, status, now(), id]);
    await addEvent(id, status, `تم التسجيل في الشحن (${provider.label}) — رقم الشحنة: ${result.carrierRef}`);
    res.json({ order: { ...(await fullOrder(id)), items: await getItems(id), events: await getEvents(id) } });
  } catch (err) {
    res.status(502).json({ error: err.message || 'فشل الاتصال بشركة الشحن' });
  }
}));

// ====== تحديث من شركة الشحن ======
adminRouter.post('/orders/:id/refresh', ah(async (req, res) => {
  const id = Number(req.params.id);
  const order = await get('SELECT * FROM orders WHERE id = ?', [id]);
  if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
  if (!order.carrier_ref) return res.status(400).json({ error: 'الطلب لسه متبعتش لشركة الشحن' });
  const provider = getShippingProvider();
  try {
    const result = await provider.getStatus(order.carrier_ref);
    if (result && result.status && result.status !== order.status) {
      await run('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?', [result.status, now(), id]);
      await addEvent(id, result.status, 'تحديث تلقائي من شركة الشحن');
    }
    res.json({ order: { ...(await fullOrder(id)), items: await getItems(id), events: await getEvents(id) } });
  } catch (err) {
    res.status(502).json({ error: err.message || 'فشل الاتصال بشركة الشحن' });
  }
}));

// ====== العملاء ======
adminRouter.get('/customers', ah(async (req, res) => {
  const customers = await all(
    `SELECT u.id, u.name, u.phone, u.email, u.created_at, COUNT(o.id) AS orders_count
     FROM users u LEFT JOIN orders o ON o.customer_id = u.id
     WHERE u.role = 'customer' GROUP BY u.id ORDER BY u.id DESC`,
  );
  res.json({ customers: customers.map((c) => ({ ...c, orders_count: Number(c.orders_count) })) });
}));

// ====== إدارة المنتجات ======
adminRouter.get('/products', ah(async (req, res) => {
  const products = await all('SELECT * FROM products ORDER BY category, id');
  res.json({ products });
}));

adminRouter.post('/products', ah(async (req, res) => {
  const b = req.body || {};
  const name = (b.name || '').trim();
  if (!name) return res.status(400).json({ error: 'اسم المنتج مطلوب' });
  const price = Number(b.price) || 0;
  const old_price = b.old_price === '' || b.old_price == null ? null : Number(b.old_price);
  const info = await run(
    `INSERT INTO products (name, image, category, price, old_price, active, created_at)
     VALUES (?, ?, ?, ?, ?, 1, ?)`,
    [name, (b.image || '').trim() || null, (b.category || '').trim() || null, price, old_price, now()],
  );
  res.status(201).json({ product: await get('SELECT * FROM products WHERE id = ?', [lastId(info)]) });
}));

adminRouter.patch('/products/:id', ah(async (req, res) => {
  const id = Number(req.params.id);
  const p = await get('SELECT * FROM products WHERE id = ?', [id]);
  if (!p) return res.status(404).json({ error: 'المنتج غير موجود' });
  const b = req.body || {};
  const name = b.name !== undefined ? (b.name || '').trim() || p.name : p.name;
  const image = b.image !== undefined ? (b.image || '').trim() || null : p.image;
  const category = b.category !== undefined ? (b.category || '').trim() || null : p.category;
  const price = b.price !== undefined ? Number(b.price) || 0 : p.price;
  const old_price = b.old_price !== undefined ? (b.old_price === '' || b.old_price == null ? null : Number(b.old_price)) : p.old_price;
  const active = b.active !== undefined ? (b.active ? 1 : 0) : p.active;
  await run('UPDATE products SET name=?, image=?, category=?, price=?, old_price=?, active=? WHERE id=?',
    [name, image, category, price, old_price, active, id]);
  res.json({ product: await get('SELECT * FROM products WHERE id = ?', [id]) });
}));

adminRouter.delete('/products/:id', ah(async (req, res) => {
  await run('DELETE FROM products WHERE id = ?', [Number(req.params.id)]);
  res.json({ ok: true });
}));
