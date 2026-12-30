import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { dataDir } from './config.js';
import { get } from './db.js';

// ===== سر التوقيع =====
// في الإنتاج: من متغير البيئة APP_SECRET.
// محليًا: يتولّد مرة ويتخزن في data/.secret عشان التوكنات تفضل شغالة.
let SECRET = process.env.APP_SECRET;
if (!SECRET) {
  const secretPath = path.join(dataDir, '.secret');
  try {
    SECRET = fs.readFileSync(secretPath, 'utf8').trim();
    if (!SECRET) throw new Error('empty');
  } catch {
    SECRET = crypto.randomBytes(48).toString('hex');
    try { fs.mkdirSync(dataDir, { recursive: true }); fs.writeFileSync(secretPath, SECRET, { mode: 0o600 }); } catch { /* ignore */ }
  }
}

// ===== كلمات السر (scrypt) =====
export function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [saltHex, hashHex] = stored.split(':');
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(hashHex, 'hex');
  const actual = crypto.scryptSync(String(password), salt, expected.length);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

// ===== التوكن (HMAC-SHA256) =====
function b64url(buf) {
  return Buffer.from(buf).toString('base64url');
}
function sign(data) {
  return crypto.createHmac('sha256', SECRET).update(data).digest('base64url');
}

export function signToken(payload, { expiresInDays = 90 } = {}) {
  const body = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + expiresInDays * 24 * 60 * 60 * 1000,
  };
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const data = b64url(JSON.stringify(body));
  const sig = sign(`${head}.${data}`);
  return `${head}.${data}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [head, data, sig] = parts;
  const expected = sign(`${head}.${data}`);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const body = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'));
    if (!body.exp || Date.now() > body.exp) return null;
    return body;
  } catch {
    return null;
  }
}

// ===== Middleware =====
export async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    const payload = verifyToken(token);
    if (!payload) return res.status(401).json({ error: 'غير مصرّح — سجّل الدخول من فضلك' });
    const user = await get(
      `SELECT id, role, name, phone, email, brand_name, governorate, shipment_nature, is_active, created_at
       FROM users WHERE id = ?`,
      [payload.uid],
    );
    if (!user) return res.status(401).json({ error: 'الحساب غير موجود' });
    if (user.role !== 'admin' && user.is_active === 0) return res.status(403).json({ error: 'الحساب موقوف' });
    req.user = user;
    next();
  } catch (e) {
    next(e);
  }
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'الصفحة دي للأدمن فقط' });
  }
  next();
}
