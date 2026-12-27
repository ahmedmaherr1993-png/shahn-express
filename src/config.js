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
    provider: (process.env.SHIPPING_PROVIDER || 'manual').toLowerCase(),
    carrier: {
      name: process.env.CARRIER_NAME || 'شركة الشحن',
      baseUrl: process.env.CARRIER_BASE_URL || '',
      apiKey: process.env.CARRIER_API_KEY || '',
      accountId: process.env.CARRIER_ACCOUNT_ID || '',
    },
  },
};
