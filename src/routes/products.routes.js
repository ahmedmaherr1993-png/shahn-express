import express from 'express';
import { all } from '../db.js';
import { ah } from '../util.js';

export const productsRouter = express.Router();

// قائمة الأقسام (مع عدد المنتجات)
productsRouter.get('/categories', ah(async (req, res) => {
  const rows = await all(
    `SELECT category, COUNT(*) AS count FROM products
     WHERE active = 1 AND category IS NOT NULL
     GROUP BY category ORDER BY count DESC`,
  );
  res.json({ categories: rows.map((r) => ({ name: r.category, count: Number(r.count) })) });
}));

// المنتجات (فلترة بالقسم + بحث)
productsRouter.get('/', ah(async (req, res) => {
  const { category, q } = req.query;
  const clauses = ['active = 1'];
  const params = [];
  if (category && String(category).trim()) { clauses.push('category = ?'); params.push(String(category).trim()); }
  if (q && String(q).trim()) { clauses.push('name LIKE ?'); params.push(`%${String(q).trim()}%`); }
  const products = await all(
    `SELECT id, name, image, category, price, old_price FROM products
     WHERE ${clauses.join(' AND ')} ORDER BY id ASC LIMIT 1000`,
    params,
  );
  res.json({ products });
}));
