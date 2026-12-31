import crypto from 'node:crypto';
import { config } from '../config.js';
import { roundMoney } from '../constants.js';

/**
 * ============================================================
 *  مزوّد J&T Express مصر (منصة jtjms المفتوحة)
 * ============================================================
 *  التوقيع والطلبات مجرّبة فعليًا على الـ Sandbox.
 *  - header digest  = Base64(MD5(bizContentJson + privateKey))
 *  - business digest = Base64(MD5(customerCode + UPPER(MD5(pwd+"jadada236t2")) + privateKey))
 *  الجسم form-urlencoded بحقل واحد: bizContent=<json>
 */

const jt = config.shipping.jt;

const md5hex = (s) => crypto.createHash('md5').update(s, 'utf8').digest('hex');
const md5b64 = (s) => crypto.createHash('md5').update(s, 'utf8').digest('base64');

function businessDigest() {
  const cipher = md5hex(jt.customerPwd + 'jadada236t2').toUpperCase();
  return md5b64(jt.customerCode + cipher + jt.privateKey);
}

async function postJT(pathname, bizObj) {
  const biz = JSON.stringify(bizObj);
  const res = await fetch(jt.base + pathname, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      apiAccount: jt.apiAccount,
      digest: md5b64(biz + jt.privateKey),
      timestamp: Date.now().toString(),
    },
    body: 'bizContent=' + encodeURIComponent(biz),
  });
  let data = {};
  try { data = await res.json(); } catch { data = {}; }
  return { httpOk: res.ok, data };
}

function sender(o) {
  return {
    name: (o.pickup_name || o.brand_name || o.customer_name || 'VOLTR').slice(0, 50),
    mobile: o.pickup_mobile || o.customer_phone || '',
    countryCode: 'EGY',
    prov: o.pickup_prov || o.pickup_city || '',
    city: o.pickup_city || o.pickup_area || o.pickup_prov || '',
    area: o.pickup_area || o.pickup_city || o.pickup_prov || '',
    street: (o.pickup_street || o.pickup_address || '').slice(0, 200),
  };
}
function receiver(o) {
  return {
    name: (o.recipient_name || '').slice(0, 50),
    mobile: o.recipient_phone || '',
    countryCode: 'EGY',
    prov: o.governorate || o.city || '',
    city: o.city || o.area || o.governorate || '',
    area: o.area || o.city || o.governorate || '',
    street: (o.dropoff_address || '').slice(0, 200),
  };
}

// ترتيب الحالات للمقارنة (علشان ما نرجّعش الشحنة لورا)
const STATUS_RANK = { new: 0, registered: 1, picked_up: 2, in_transit: 3, out_for_delivery: 4, delivered: 5, returned: 5, cancelled: 5 };

// تحويل مسح J&T لحالة عندنا — بيعتمد على scanType/scanTypeCode/desc
function mapScan(detail) {
  const s = (String(detail?.scanType || '') + ' ' + String(detail?.desc || '')).toLowerCase();
  const code = Number(detail?.scanTypeCode);
  // تسليم (توقيع الاستلام)
  if (/sign|signed|签收|已签收|successfully delivered|delivered to|proof of delivery|\bpod\b/.test(s)) return 'delivered';
  // مرتجع
  if (/return|returned|退回|退件|rejected|refused|undeliver/.test(s)) return 'returned';
  // خارج للتسليم
  if (/out.?for.?deliver|delivering|dispatch|派件|派送|delivery scan|courier.*deliver/.test(s)) return 'out_for_delivery';
  // استلام من الراسل
  if (/pickup|pick.?up|揽收|取件|collected the shipment/.test(s) || code === 10) return 'picked_up';
  // في الطريق (إرسال / وصول لفرع / ترحيل)
  if (/sending|sent|depart|arrival|arrived|transit|transport|发出|运输|到件|入仓|出仓|hub|forward/.test(s)) return 'in_transit';
  return null;
}

// بناء جسم طلب J&T (addOrder) — operateType: 1 إنشاء، 2 تعديل
function buildOrderBiz(order, operateType) {
  const biz = {
    customerCode: jt.customerCode,
    digest: businessDigest(),
    txlogisticId: order.code,
    expressType: 'EZ',
    deliveryType: '04',
    payType: 'PP_CASH',
    goodsType: 'ITN16',
    weight: String(order.weight || 1),
    totalQuantity: '1',
    operateType,
    sender: sender(order),
    receiver: receiver(order),
    remark: (order.notes || '').slice(0, 200),
    // إجمالي اللي المندوب يحصّله (شامل الشحن) لكل أنواع الشحنات.
    // لازم يتبعت حتى لو صفر: لو الحقل ناقص في التعديل، J&T بتسيب المبلغ القديم.
    itemsValue: String(roundMoney(order.collected_amount)),
    priceCurrency: 'EGP',
  };
  return biz;
}

export const jtProvider = {
  name: 'jt',
  label: jt.mode === 'prod' ? 'J&T Express' : 'J&T (تجريبي)',
  portalUrl: jt.portalUrl,
  get configured() {
    return Boolean(jt.apiAccount && jt.privateKey && jt.customerCode && jt.customerPwd);
  },

  /** إنشاء شحنة عند J&T → يرجّع رقم البوليصة (billCode) */
  async createShipment(order) {
    if (!this.configured) throw new Error('إعدادات J&T ناقصة');
    const { data } = await postJT('/api/order/addOrder', buildOrderBiz(order, 1));
    if (String(data.code) !== '1') {
      throw new Error(`J&T رفضت الطلب: ${data.msg || 'خطأ'} (${data.code || '؟'})`);
    }
    return {
      carrierRef: String(data.data.billCode),
      carrierName: jtProvider.label,
      status: 'registered',
      codAmount: roundMoney(order.collected_amount),
      raw: data.data,
    };
  },

  /** تعديل شحنة قائمة عند J&T (operateType=2) — يشتغل فقط قبل استلام المندوب للشحنة */
  async modify(order) {
    if (!this.configured) throw new Error('إعدادات J&T ناقصة');
    const { data } = await postJT('/api/order/addOrder', buildOrderBiz(order, 2));
    if (String(data.code) !== '1') {
      // 145003042 = فشل تعديل الطلب (غالبًا لأن الشحنة اتستلمت بالفعل)
      const locked = String(data.code) === '145003042';
      const e = new Error(locked
        ? 'J&T رفضت التعديل من هنا — غالبًا المندوب استلم الشحنة (145003042)'
        : `J&T رفضت التعديل: ${data.msg || 'خطأ'} (${data.code || '؟'})`);
      e.status = 409;
      throw e;
    }
    return { carrierRef: order.carrier_ref, raw: data.data };
  },

  /** إلغاء شحنة عند J&T (orderType=1 لتجنّب باج داخلي عندهم مع 2) */
  async cancel(order) {
    if (!this.configured) throw new Error('إعدادات J&T ناقصة');
    const biz = {
      txlogisticId: order.code,
      orderType: 1,
      reason: 'ألغاها التاجر/الإدارة',
      customerCode: jt.customerCode,
      digest: businessDigest(),
    };
    const { data } = await postJT('/api/order/cancelOrder', biz);
    if (String(data.code) !== '1') {
      throw new Error(`J&T رفضت الإلغاء: ${data.msg || 'خطأ'} (${data.code || '؟'})`);
    }
    return { ok: true, raw: data.data };
  },

  /** جلب بوليصة J&T كـ PDF (base64) عبر printOrder */
  async getWaybill(billCode, { printSize = 0, printCod = 1 } = {}) {
    if (!this.configured) throw new Error('إعدادات J&T ناقصة');
    if (!billCode) throw new Error('الشحنة ملهاش رقم بوليصة بعد');
    const biz = {
      customerCode: jt.customerCode,
      digest: businessDigest(),
      billCode: String(billCode),
      printSize, printCod, showCustomerOrderId: 1,
    };
    const { data } = await postJT('/api/order/printOrder', biz);
    if (String(data.code) !== '1' || !(data.data && data.data.base64EncodeContent)) {
      throw new Error(`J&T: ${data.msg || 'تعذّر جلب البوليصة'} (${data.code || '؟'})`);
    }
    return { base64: data.data.base64EncodeContent, billCode: data.data.billCode || billCode };
  },

  /** تتبّع شحنة عبر رقم البوليصة */
  async getStatus(carrierRef) {
    if (!this.configured || !carrierRef) return null;
    const { data } = await postJT('/api/logistics/trace', { billCodes: String(carrierRef) });
    if (String(data.code) !== '1') return null;
    const rec = (data.data || [])[0];
    const details = (rec && rec.details) || [];
    // أعلى حالة وصلتها الشحنة عبر كل المسحات (مش آخر مسح بس)
    let best = null; let bestRank = -1;
    for (const d of details) { const s = mapScan(d); const rk = STATUS_RANK[s] ?? -1; if (s && rk > bestRank) { best = s; bestRank = rk; } }
    const last = details[0] || null; // التتبّع بيرجع الأحدث أولًا
    // استخراج اسم المندوب ورقمه من مسح «خارج للتسليم» (أو أي مسح فيه مندوب)
    let courierName = null; let courierPhone = null;
    for (const d of details) {
      const m = String(d.desc || '').match(/courier\s+(.+?)\s*\((\d{6,})\)/i);
      if (m) {
        courierPhone = m[2]; courierName = m[1].trim();
        if (Number(d.scanTypeCode) === 94 || /is delivering/i.test(d.desc)) break; // الأفضل مندوب التسليم
      }
    }
    return { status: best, courierName, courierPhone, lastDesc: last ? (last.desc || '') : '', events: details, raw: data.data };
  },

  /**
   * قراءة مبلغ التحصيل الحالي من J&T عبر getOrders — لمزامنة أي تعديل تم على موقعهم.
   * null = الشحنة مش موجودة/خطأ. { amount: null } = موجودة ومن غير مبلغ مسجّل.
   */
  async getRemoteAmount(txlogisticId) {
    if (!this.configured || !txlogisticId) return null;
    const { data } = await postJT('/api/order/getOrders', {
      command: 1, serialNumber: [String(txlogisticId)], customerCode: jt.customerCode, digest: businessDigest(),
    });
    if (String(data.code) !== '1') return null;
    const rec = (data.data || [])[0];
    if (!rec) return null;
    if (rec.itemsValue == null || rec.itemsValue === '') return { amount: null };
    const v = Number(rec.itemsValue);
    return Number.isFinite(v) ? { amount: roundMoney(v) } : null;
  },
};
