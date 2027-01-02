// حسابات مبلغ التحصيل بين VOLTR و J&T — بقاعدة مؤقتة و J&T وهمية (مفيش اتصال حقيقي)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voltr-test-'));
process.env.DB_URL = 'file:' + path.join(dir, 'test.db').replaceAll('\\', '/');
process.env.SHIPPING_PROVIDER = 'jt';
process.env.JT_MODE = 'sandbox';

const jt = { orders: new Map(), sent: [], rejectModify: false, scans: [] };
globalThis.fetch = async (url, init) => {
  const biz = JSON.parse(decodeURIComponent(String(init.body).replace('bizContent=', '')));
  const reply = (data, code = '1') => ({ ok: true, json: async () => ({ code, msg: code === '1' ? 'success' : 'fail', data }) });
  if (url.endsWith('/addOrder')) {
    jt.sent.push(biz);
    if (biz.operateType === 2 && jt.rejectModify) return reply(null, '145003042');
    const cur = jt.orders.get(biz.txlogisticId) || {};
    if ('itemsValue' in biz) cur.itemsValue = Number(biz.itemsValue); // زي J&T: الحقل الناقص بيسيب القديم
    jt.orders.set(biz.txlogisticId, cur);
    return reply({ billCode: 'T' + biz.txlogisticId });
  }
  if (url.endsWith('/getOrders')) { const o = jt.orders.get(biz.serialNumber[0]); return reply(o ? [{ ...o }] : []); }
  if (url.endsWith('/trace')) return reply([{ details: jt.scans }]);
  throw new Error('unexpected ' + url);
};

const { initDb, run, get, lastId, now, removeShippingFees } = await import('../src/db.js');
const { buildMerchantStatement } = await import('../src/statement.js');
const { createShipment, shipOrder, editOrderAmount, syncOrderStatuses, merchantBalance } = await import('../src/orders.service.js');
await initDb();
const merchantId = lastId(await run("INSERT INTO users (role,name,phone,email,password_hash,created_at) VALUES ('customer','t','01000000000','t@test','x',?)", [now()]));

const row = (id) => get('SELECT * FROM orders WHERE id = ?', [id]);
async function ship(over = {}) {
  const { id } = await createShipment({ merchantId, type: 'collect_deliver', recipient_name: 'x', recipient_phone: '01000000000', governorate: 'القاهرة', city: 'c', area: 'a', address: 's', order_value: 15300, ...over });
  await shipOrder(id);
  return row(id);
}
const settle = (id) => run("UPDATE orders SET carrier_cod_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", [id]);
// شحنة من أيام رسوم الشحن: VOLTR كاتب 15400 شامل 100 شحن، و atJt = المسجّل عند J&T
async function legacy({ atJt = 15300, known = null, status = 'registered' } = {}) {
  const o = await ship();
  jt.orders.get(o.code).itemsValue = atJt;
  await run('UPDATE orders SET collected_amount = 15400, cod_amount = 15400, shipping_fee = 100, carrier_cod = ?, carrier_cod_at = NULL, status = ? WHERE id = ?', [known, status, o.id]);
  return row(o.id);
}
const migrate = async () => { await run('DROP TABLE orders_before_fee_removal'); await removeShippingFees(); };
const net = async () => (await merchantBalance(merchantId)).net_balance;

test('J&T gets the same total VOLTR shows, for every shipment type', async () => {
  for (const [over, total] of [[{}, 15300], [{ type: 'deliver_only' }, 0], [{ type: 'deliver_exchange', replacement_value: 250 }, 250]]) {
    const o = await ship(over);
    assert.equal(o.collected_amount, total);
    assert.equal(jt.sent.at(-1).itemsValue, String(total));
    assert.equal(o.carrier_cod, total);
    assert.equal(o.shipping_fee, 0);
  }
});

test('marking as paid sends an explicit zero and charges the merchant nothing', async () => {
  const o = await ship();
  await editOrderAmount(o.id, 0);
  assert.equal(jt.sent.at(-1).operateType, 2);
  assert.equal(jt.sent.at(-1).itemsValue, '0');
  assert.equal(jt.orders.get(o.code).itemsValue, 0);
  const r = await row(o.id);
  assert.deepEqual([r.collected_amount, r.order_value, r.carrier_cod], [0, 0, 0]);
  const before = await net();
  await run("UPDATE orders SET status = 'delivered' WHERE id = ?", [o.id]);
  assert.equal(await net(), before);
});

test('an edit J&T rejects changes nothing locally', async () => {
  const o = await ship();
  jt.rejectModify = true;
  await assert.rejects(editOrderAmount(o.id, 500), (e) => e.status === 409);
  jt.rejectModify = false;
  assert.deepEqual(await row(o.id), o);
});

test('blank, negative and non-numeric amounts are refused', async () => {
  const o = await ship();
  for (const bad of ['', null, undefined, -1, 'abc']) await assert.rejects(editOrderAmount(o.id, bad), (e) => e.status === 400);
});

test('removing the fee drops it from older shipments without changing what merchants are owed', async () => {
  const undelivered = await legacy();
  const before = await net();
  const delivered = await legacy({ status: 'delivered' });
  const owed = await net() - before;
  const withFee = await legacy({ atJt: 15400, known: 15400, status: 'delivered' });
  const total = await net();
  await migrate();
  for (const o of [undelivered, delivered]) {
    const r = await row(o.id);
    assert.deepEqual([r.collected_amount, r.cod_amount, r.order_value, r.shipping_fee], [15300, 15300, 15300, 0]);
  }
  // J&T مسجّلة عندها المبلغ شامل الشحن: المندوب هيحصّل 15400 فعلًا، فما نغيّرش المكتوب
  assert.equal((await row(withFee.id)).collected_amount, 15400);
  assert.equal(owed, 15300);
  assert.equal(await net(), total);
  // النسخة الاحتياطية فيها الأصل، والتشغيل تاني مابيعملش حاجة
  assert.equal((await get('SELECT collected_amount c FROM orders_before_fee_removal WHERE id = ?', [delivered.id])).c, 15400);
  const again = await legacy(); await removeShippingFees();
  assert.equal((await row(again.id)).collected_amount, 15400);
  await run('DELETE FROM order_events WHERE order_id = ?', [again.id]);
  await run('DELETE FROM orders WHERE id = ?', [again.id]);
});

test('an amount changed on the J&T site is taken exactly as it is', async () => {
  for (const [start, edited] of [[{}, 15000], [{ atJt: 15400, known: 15400 }, 15300]]) {
    const o = await legacy(start);
    jt.orders.get(o.code).itemsValue = edited;
    await syncOrderStatuses();
    const r = await row(o.id);
    assert.deepEqual([r.collected_amount, r.order_value, r.shipping_fee, r.carrier_cod], [edited, edited, 0, edited]);
  }
});

test('the statement adds up and never mentions shipping deductions', async () => {
  const { default: ExcelJS } = await import('exceljs');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.load((await buildMerchantStatement(merchantId)).buffer);
  const ws = wb.worksheets[0]; const cells = []; let rows = 0; let sum = 0;
  ws.eachRow((r, n) => r.eachCell((c) => cells.push(String(c.value))) || (n > 5 && typeof r.getCell(1).value === 'number' && (rows += 1, sum += r.getCell(9).value)));
  assert.ok(!cells.some((c) => c.includes('خصم الشحن')));
  assert.ok(rows > 0);
  assert.equal(sum, await net());
});

test('a stale read right after our own edit does not undo it', async () => {
  const o = await ship();
  await editOrderAmount(o.id, 500);
  jt.orders.get(o.code).itemsValue = 15300;
  await syncOrderStatuses();
  assert.equal((await row(o.id)).collected_amount, 500);
});

test('a reply with no amount never wipes a known amount', async () => {
  const o = await ship(); await settle(o.id);
  delete jt.orders.get(o.code).itemsValue;
  await syncOrderStatuses();
  assert.equal((await row(o.id)).collected_amount, 15300);
});
