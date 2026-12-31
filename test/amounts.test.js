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

const { initDb, run, get, lastId, now } = await import('../src/db.js');
const { createShipment, shipOrder, editOrderAmount, syncOrderStatuses, merchantBalance, confirmCarrierAmount } = await import('../src/orders.service.js');
await initDb();
const merchantId = lastId(await run("INSERT INTO users (role,name,phone,email,password_hash,created_at) VALUES ('customer','t','01000000000','t@test','x',?)", [now()]));

const row = (id) => get('SELECT * FROM orders WHERE id = ?', [id]);
async function ship(over = {}) {
  const { id } = await createShipment({ merchantId, type: 'collect_deliver', recipient_name: 'x', recipient_phone: '01000000000', governorate: 'القاهرة', city: 'c', area: 'a', address: 's', order_value: 15300, ...over });
  await shipOrder(id);
  return row(id);
}
const settle = (id) => run("UPDATE orders SET carrier_cod_at = '2020-01-01T00:00:00.000Z' WHERE id = ?", [id]);
// شحنة اتعملت قبل التصليح: J&T عندها قيمة الأوردر من غير الشحن
async function legacy() {
  const o = await ship();
  jt.orders.get(o.code).itemsValue = 15300;
  await run('UPDATE orders SET carrier_cod = NULL, carrier_cod_at = NULL WHERE id = ?', [o.id]);
  return o;
}

test('J&T gets the same total VOLTR shows, for every shipment type', async () => {
  for (const [over, total] of [[{}, 15400], [{ type: 'deliver_only' }, 100], [{ type: 'deliver_exchange', replacement_value: 250 }, 250]]) {
    const o = await ship(over);
    assert.equal(o.collected_amount, total);
    assert.equal(jt.sent.at(-1).itemsValue, String(total));
    assert.equal(o.carrier_cod, total);
  }
});

test('marking as paid sends an explicit zero and leaves shipping owed by the merchant', async () => {
  const o = await ship();
  await editOrderAmount(o.id, 0);
  assert.equal(jt.sent.at(-1).operateType, 2);
  assert.equal(jt.sent.at(-1).itemsValue, '0');
  assert.equal(jt.orders.get(o.code).itemsValue, 0);
  const r = await row(o.id);
  assert.deepEqual([r.collected_amount, r.order_value, r.carrier_cod], [0, 0, 0]);
  const before = (await merchantBalance(merchantId)).net_balance;
  await run("UPDATE orders SET status = 'delivered' WHERE id = ?", [o.id]);
  assert.equal((await merchantBalance(merchantId)).net_balance - before, -100);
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

test('an older shipment keeps its books and only records what J&T holds', async () => {
  const o = await legacy();
  await syncOrderStatuses();
  const r = await row(o.id);
  assert.deepEqual([r.collected_amount, r.order_value, r.carrier_cod], [15400, 15300, 15300]);
});

test('an amount changed on the J&T site is taken as the full total, without adding shipping again', async () => {
  for (const first of [true, false]) {
    const o = await legacy();
    if (first) await syncOrderStatuses();
    jt.orders.get(o.code).itemsValue = 15400;
    await syncOrderStatuses();
    const r = await row(o.id);
    assert.deepEqual([r.collected_amount, r.order_value, r.carrier_cod], [15400, 15300, 15400]);
  }
});

test('a stale read right after our own edit does not undo it', async () => {
  const o = await ship();
  await editOrderAmount(o.id, 500);
  jt.orders.get(o.code).itemsValue = 15400;
  await syncOrderStatuses();
  assert.equal((await row(o.id)).collected_amount, 500);
});

test('a reply with no amount never wipes a known amount', async () => {
  const o = await ship(); await settle(o.id);
  delete jt.orders.get(o.code).itemsValue;
  await syncOrderStatuses();
  assert.equal((await row(o.id)).collected_amount, 15400);
});

test('confirming a J&T site edit updates VOLTR only when J&T really holds that amount', async () => {
  const o = await legacy();
  await run("UPDATE orders SET status = 'out_for_delivery' WHERE id = ?", [o.id]);
  const before = await row(o.id);
  assert.deepEqual(await confirmCarrierAmount(o.id, 9000), { matched: false, amount: 15300 });
  assert.deepEqual(await row(o.id), before);
  jt.orders.get(o.code).itemsValue = 9000;
  assert.deepEqual(await confirmCarrierAmount(o.id, 9000), { matched: true, amount: 9000 });
  const r = await row(o.id);
  assert.deepEqual([r.collected_amount, r.order_value, r.carrier_cod], [9000, 8900, 9000]);
});
