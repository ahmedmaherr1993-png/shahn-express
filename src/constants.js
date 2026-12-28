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

export const GOVERNORATES = [
  'القاهرة', 'الجيزة', 'الإسكندرية', 'القليوبية', 'الدقهلية', 'الشرقية', 'الغربية',
  'المنوفية', 'البحيرة', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس',
  'شمال سيناء', 'جنوب سيناء', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج',
  'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الوادي الجديد', 'مطروح',
];
