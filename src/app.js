import express from 'express';
import { config, publicDir } from './config.js';
import { get, run, now } from './db.js';
import { hashPassword } from './auth.js';
import { STATUSES, PAYMENT_TYPES } from './constants.js';
import { shippingInfo } from './shipping/index.js';
import { authRouter } from './routes/auth.routes.js';
import { ordersRouter, trackRouter } from './routes/orders.routes.js';
import { adminRouter } from './routes/admin.routes.js';
import { productsRouter } from './routes/products.routes.js';

// تجهيز حساب الأدمن أول مرة (idempotent)
export async function seedAdmin() {
  const email = config.admin.email.toLowerCase();
  // لا ننشئ أدمن طالما فيه أدمن موجود بالفعل (يمنع التكرار لو اتغيّر الإيميل)
  const existing = await get("SELECT id FROM users WHERE role = 'admin' LIMIT 1");
  if (!existing) {
    await run(
      `INSERT INTO users (role, name, phone, email, password_hash, created_at)
       VALUES ('admin', ?, NULL, ?, ?, ?)`,
      [config.admin.name, email, hashPassword(config.admin.password), now()],
    );
    console.log(`✅ تم إنشاء حساب الأدمن: ${email}`);
  }
}

// يبني تطبيق Express جاهز (بدون تشغيل سيرفر) — يُستخدم محليًا وعلى Vercel
export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());

  app.get('/healthz', (req, res) => res.json({ ok: true }));

  app.get('/api/config', (req, res) => {
    res.json({
      app_name: 'AT PRO NUTRITION',
      currency: 'ج',
      statuses: STATUSES,
      payment_types: PAYMENT_TYPES,
      shipping: shippingInfo(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/track', trackRouter);
  app.use('/api/admin', adminRouter);

  app.use(express.static(publicDir));
  app.get('*', (req, res) => res.sendFile('index.html', { root: publicDir }));

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  });

  return app;
}
