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
