import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// جذر المشروع = المجلد اللي فوق src
export const rootDir = path.resolve(__dirname, '..');
export const dataDir = path.join(rootDir, 'data');
export const publicDir = path.join(rootDir, 'public');

export const config = {
  port: Number(process.env.PORT) || 3000,

  admin: {
    email: process.env.ADMIN_EMAIL || 'admin@shahn.local',
    password: process.env.ADMIN_PASSWORD || 'admin12345',
    name: process.env.ADMIN_NAME || 'مدير النظام',
  },

  // إعدادات الربط مع شركة الشحن
  shipping: {
    // المزوّد الافتراضي J&T (وضع Sandbox للتجربة؛ للإنتاج: JT_MODE=prod + بيانات حقيقية)
    provider: (process.env.SHIPPING_PROVIDER || 'jt').toLowerCase(),
    carrier: {
      name: process.env.CARRIER_NAME || 'شركة الشحن',
      baseUrl: process.env.CARRIER_BASE_URL || '',
      apiKey: process.env.CARRIER_API_KEY || '',
      accountId: process.env.CARRIER_ACCOUNT_ID || '',
    },
    // J&T Express مصر. Sandbox يستخدم حساب التجربة العام من توثيق J&T.
    // للإنتاج: اضبط JT_MODE=prod و JT_API_ACCOUNT/JT_PRIVATE_KEY/JT_CUSTOMER_CODE/JT_CUSTOMER_PWD.
    jt: (() => {
      const mode = (process.env.JT_MODE || 'sandbox').toLowerCase();
      const sandbox = mode !== 'prod';
      return {
        mode,
        base: (process.env.JT_BASE || (sandbox
          ? 'https://demoopenapi.jtjms-eg.com/webopenplatformapi'
          : 'https://openapi.jtjms-eg.com/webopenplatformapi')).replace(/\/$/, ''),
        apiAccount: process.env.JT_API_ACCOUNT || (sandbox ? '292508153084379141' : ''),
        privateKey: process.env.JT_PRIVATE_KEY || (sandbox ? 'a0a1047cce70493c9d5d29704f05d0d9' : ''),
        customerCode: process.env.JT_CUSTOMER_CODE || (sandbox ? 'J0086024138' : ''),
        customerPwd: process.env.JT_CUSTOMER_PWD || (sandbox ? 'KO6w29g2' : ''),
        // موقع عملاء J&T — المكان الوحيد لتعديل المبلغ بعد استلام المندوب
        portalUrl: process.env.JT_PORTAL_URL || 'https://vip.jtjms-eg.com/',
      };
    })(),
  },
};
