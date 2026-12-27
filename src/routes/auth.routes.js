import express from 'express';
import { get, run, lastId, now } from '../db.js';
import { ah } from '../util.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  authenticate,
} from '../auth.js';

export const authRouter = express.Router();

function publicUser(u) {
  return { id: u.id, role: u.role, name: u.name, phone: u.phone, email: u.email };
}

authRouter.post('/register', ah(async (req, res) => {
  const name = (req.body.name || '').trim();
  const phone = (req.body.phone || '').trim();
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');

  if (!name) return res.status(400).json({ error: 'الاسم مطلوب' });
  if (!email || !email.includes('@'))
    return res.status(400).json({ error: 'إيميل غير صحيح' });
  if (password.length < 6)
    return res.status(400).json({ error: 'كلمة السر لازم 6 حروف على الأقل' });
  if (await get('SELECT id FROM users WHERE email = ?', [email]))
    return res.status(409).json({ error: 'الإيميل ده مسجّل قبل كده' });

  const info = await run(
    `INSERT INTO users (role, name, phone, email, password_hash, created_at)
     VALUES ('customer', ?, ?, ?, ?, ?)`,
    [name, phone || null, email, hashPassword(password), now()],
  );
  const user = { id: lastId(info), role: 'customer', name, phone, email };
  const token = signToken({ uid: user.id, role: user.role });
  res.status(201).json({ token, user: publicUser(user) });
}));

authRouter.post('/login', ah(async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user || !verifyPassword(password, user.password_hash))
    return res.status(401).json({ error: 'الإيميل أو كلمة السر غير صحيحة' });
  const token = signToken({ uid: user.id, role: user.role });
  res.json({ token, user: publicUser(user) });
}));

authRouter.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});
