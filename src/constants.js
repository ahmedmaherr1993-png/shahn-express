// حالات الشحنة بالترتيب المنطقي
export const STATUSES = [
  { key: 'new', label: 'جديد' },
  { key: 'registered', label: 'تم التسجيل في الشحن' },
  { key: 'picked_up', label: 'تم الاستلام من الراسل' },
  { key: 'in_transit', label: 'في الطريق' },
  { key: 'out_for_delivery', label: 'خارج للتسليم' },
  { key: 'delivered', label: 'تم التسليم' },
  { key: 'returned', label: 'مرتجع' },
  { key: 'cancelled', label: 'ملغي' },
];

export const STATUS_KEYS = STATUSES.map((s) => s.key);

export const STATUS_LABELS = Object.fromEntries(
  STATUSES.map((s) => [s.key, s.label]),
);

export const PAYMENT_TYPES = [
  { key: 'cod', label: 'تحصيل عند الاستلام (COD)' },
  { key: 'prepaid', label: 'مدفوع مقدمًا' },
];
export const PAYMENT_KEYS = PAYMENT_TYPES.map((p) => p.key);

// أنواع الشحنات (VOLTR)
export const SHIPMENT_TYPES = [
  { key: 'collect_deliver', label: 'تسليم وتحصيل' },   // يُحصّل: قيمة الأوردر + الشحن
  { key: 'deliver_only', label: 'تسليم فقط' },          // يُحصّل: الشحن فقط
  { key: 'deliver_exchange', label: 'تسليم واستبدال' }, // يُحصّل: قيمة الاستبدال
];
export const SHIPMENT_TYPE_KEYS = SHIPMENT_TYPES.map((t) => t.key);
export const SHIPMENT_TYPE_LABELS = Object.fromEntries(SHIPMENT_TYPES.map((t) => [t.key, t.label]));

export const DEFAULT_SHIPPING_FEE = 100;
export const RETURN_FEE = 90;

// حساب المبلغ المُحصّل من المستلم حسب نوع الشحنة
export function computeCollected(type, orderValue, replacementValue, shippingFee) {
  const ov = Number(orderValue) || 0;
  const rv = Number(replacementValue) || 0;
  const sf = Number(shippingFee) || 0;
  if (type === 'deliver_only') return sf;
  if (type === 'deliver_exchange') return rv;
  return ov + sf; // collect_deliver
}

export const roundMoney = (v) => Math.round((Number(v) || 0) * 100) / 100;

// عكس computeCollected: من إجمالي اللي المندوب هيحصّله نرجّع قيم الشحنة (الإجمالي شامل الشحن)
export function amountsFromCollected(order, total) {
  const collected = roundMoney(total);
  let order_value = Number(order.order_value) || 0;
  let replacement_value = Number(order.replacement_value) || 0;
  if (order.type === 'collect_deliver') order_value = roundMoney(Math.max(0, collected - (Number(order.shipping_fee) || 0)));
  if (order.type === 'deliver_exchange') replacement_value = collected;
  return { order_value, replacement_value, collected_amount: collected, cod_amount: collected };
}

export const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'الغربية',
  'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس',
  'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج',
  'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح',
];

// ===== تحقّق رقم الموبايل المصري =====
// يشيل المسافات والرموز، ويحوّل +20/0020 لـ 0
export function normalizePhone(p) {
  let s = String(p || '').replace(/[^\d]/g, '');
  if (s.startsWith('0020')) s = '0' + s.slice(4);
  else if (s.startsWith('20') && s.length === 12) s = '0' + s.slice(2);
  return s;
}
// موبايل مصري صحيح: 11 رقم يبدأ بـ 010/011/012/015
export function isEgMobile(p) {
  return /^01[0125]\d{8}$/.test(normalizePhone(p));
}
export const PHONE_HINT = 'لازم 11 رقم ويبدأ بـ 01 (مثال: 01012345678)';
