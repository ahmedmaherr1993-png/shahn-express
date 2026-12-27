// نقطة التشغيل المحلية (سيرفر دائم). على Vercel تُستخدم api/index.js بدلًا منها.
import { config } from './src/config.js';
import { initDb, seedProducts } from './src/db.js';
import { createApp, seedAdmin } from './src/app.js';
import { shippingInfo } from './src/shipping/index.js';

async function main() {
  await initDb();
  await seedAdmin();
  await seedProducts();
  createApp().listen(config.port, () => {
    console.log(`🚚 التطبيق شغّال على: http://localhost:${config.port}`);
    console.log(`   مزوّد الشحن الحالي: ${shippingInfo().label}`);
  });
}

main().catch((err) => {
  console.error('فشل إقلاع السيرفر:', err);
  process.exit(1);
});
