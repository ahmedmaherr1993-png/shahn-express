// نقطة الدخول على Vercel (دالة Serverless). بتبني تطبيق Express وتصدّره كـ handler.
import { initDb, seedProducts } from '../src/db.js';
import { createApp, seedAdmin } from '../src/app.js';

// يشتغل مرة لكل cold start
await initDb();
await seedAdmin();
await seedProducts();

export default createApp();
