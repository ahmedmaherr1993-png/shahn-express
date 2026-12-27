import crypto from 'node:crypto';

/**
 * المزوّد اليدوي — الوضع الافتراضي.
 * مش بيتصل بأي شركة، بس بيولّد رقم شحنة داخلي، والأدمن بيحدّث الحالة بإيده.
 * بيشتغل من غير أي إعدادات، ومناسب لحد ما يوصلك الـ API من شركة الشحن.
 */
export const manualProvider = {
  name: 'manual',
  label: 'ربط يدوي',
  configured: true,

  async createShipment(order) {
    const ref =
      'MAN-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    return {
      carrierRef: ref,
      carrierName: 'يدوي',
      status: 'registered',
      raw: { mode: 'manual', note: 'تم التسجيل يدويًا — حدّث الحالة من لوحة الأدمن' },
    };
  },

  async getStatus(/* carrierRef */) {
    // مفيش تتبّع أوتوماتيك في الوضع اليدوي
    return null;
  },
};
