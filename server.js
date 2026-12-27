import express from 'express';
import { config, publicDir } from './src/config.js';
import { initDb, get, run, now } from './src/db.js';
import { hashPassword } from './src/auth.js';
import { STATUSES, PAYMENT_TYPES } from './src/constants.js';
import { shippingInfo } from './src/shipping/index.js';
import { authRouter } from './src/routes/auth.routes.js';
import { ordersRouter, trackRouter } from './src/routes/orders.routes.js';
import { adminRouter } from './src/routes/admin.routes.js';

// ====== تجهيز حساب الأدمن أول مرة ======
async function seedAdmin() {
  const email = config.admin.email.toLowerCase();
  const existing = await get('SELECT id FROM users WHERE email = ?', [email]);
  if (!existing) {
    await run(
      `INSERT INTO users (role, name, phone, email, password_hash, created_at)
       VALUES ('admin', ?, NULL, ?, ?, ?)`,
      [config.admin.name, email, hashPassword(config.admin.password), now()],
    );
    console.log(`✅ تم إنشاء حساب الأدمن: ${email}`);
  }
}

async function main() {
  await initDb();
  await seedAdmin();

  const app = express();
  app.set('trust proxy', 1); // خلف بروكسي الاستضافة (Render)
  app.use(express.json());

  app.get('/healthz', (req, res) => res.json({ ok: true }));

  app.get('/api/config', (req, res) => {
    res.json({
      app_name: 'شحن إكسبريس',
      statuses: STATUSES,
      payment_types: PAYMENT_TYPES,
      shipping: shippingInfo(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/orders', ordersRouter);
  app.use('/api/track', trackRouter);
  app.use('/api/admin', adminRouter);

  app.use(express.static(publicDir));
  app.get('*', (req, res) => res.sendFile('index.html', { root: publicDir }));

  // معالج أخطاء عام
  app.use((err, req, res, next) => {
    console.error(err);
    res.status(500).json({ error: 'حصل خطأ في السيرفر' });
  });

  app.listen(config.port, () => {
    console.log(`🚚 التطبيق شغّال على: http://localhost:${config.port}`);
    console.log(`   مزوّد الشحن الحالي: ${shippingInfo().label}`);
  });
}

main().catch((err) => {
  console.error('فشل إقلاع السيرفر:', err);
  process.exit(1);
});
