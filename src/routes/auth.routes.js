import express from 'express';
import { get, run, lastId, now } from '../db.js';
import { ah } from '../util.js';
import { hashPassword, verifyPassword, signToken, authenticate } from '../auth.js';
import { isEgMobile, normalizePhone, PHONE_HINT } from '../constants.js';

export const authRouter = express.Router();

function publicUser(u) {
  return {
    id: u.id, role: u.role, name: u.name, phone: u.phone, email: u.email,
    brand_name: u.brand_name, governorate: u.governorate, shipment_nature: u.shipment_nature,
  };
}

// تسجيل تاجر جديد — كل الحقول إجبارية + الموافقة على الشروط
authRouter.post('/register', ah(async (req, res) => {
  const b = req.body || {};
  const name = (b.name || '').trim();
  const phone = normalizePhone(b.phone);
  const email = (b.email || '').trim().toLowerCase();
  const password = String(b.password || '');
  const brand_name = (b.brand_name || '').trim();
  const governorate = (b.governorate || '').trim();
  const shipment_nature = (b.shipment_nature || '').trim();
  const pickup_prov = (b.pickup_prov || governorate || '').trim();
  const pickup_city = (b.pickup_city || '').trim();
  const pickup_area = (b.pickup_area || '').trim();
  const pickup_street = (b.pickup_street || '').trim();
  const agreed = b.agreed_terms === true || b.agreed_terms === 'true' || b.agreed_terms === 1;

  if (name.split(/\s+/).filter(Boolean).length < 3) return res.status(400).json({ error: 'الاسم لازم يكون ثلاثي' });
  if (!isEgMobile(phone)) return res.status(400).json({ error: 'رقم الموبايل غير صحيح — ' + PHONE_HINT });
  if (!email || !email.includes('@')) return res.status(400).json({ error: 'إيميل غير صحيح' });
  if (password.length < 6) return res.status(400).json({ error: 'كلمة السر لازم 6 حروف على الأقل' });
  if (!brand_name) return res.status(400).json({ error: 'اسم البراند مطلوب' });
  if (!governorate) return res.status(400).json({ error: 'المحافظة/المكان مطلوب' });
  if (!shipment_nature) return res.status(400).json({ error: 'طبيعة الشحنات مطلوبة' });
  if (!agreed) return res.status(400).json({ error: 'لازم توافق على الشروط والأحكام' });
  if (await get('SELECT id FROM users WHERE email = ?', [email])) return res.status(409).json({ error: 'الإيميل مسجّل قبل كده' });

  const info = await run(
    `INSERT INTO users (role, name, phone, email, password_hash, brand_name, governorate, shipment_nature,
                        pickup_prov, pickup_city, pickup_area, pickup_street, is_active, agreed_terms, created_at)
     VALUES ('customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, ?)`,
    [name, phone, email, hashPassword(password), brand_name, governorate, shipment_nature,
     pickup_prov || null, pickup_city || null, pickup_area || null, pickup_street || null, now()],
  );
  const user = { id: lastId(info), role: 'customer', name, phone, email, brand_name, governorate, shipment_nature };
  const token = signToken({ uid: user.id, role: user.role });
  res.status(201).json({ token, user });
}));

authRouter.post('/login', ah(async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !verifyPassword(password, user.password_hash)) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
  if (user.role !== 'admin' && user.is_active === 0) return res.status(403).json({ error: 'الحساب موقوف — تواصل مع الإدارة' });
  const token = signToken({ uid: user.id, role: user.role });
  res.json({ token, user: publicUser(user) });
}));

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});
