import { config } from '../config.js';

/**
 * ============================================================
 *  مزوّد شركة الشحن (API حقيقي)
 * ============================================================
 *
 *  ده المكان الوحيد اللي هتعدّله لما شركة الشحن تديك بيانات الربط.
 *  كل اللي عليك:
 *   1) في ملف .env حُط:
 *        SHIPPING_PROVIDER=carrier
 *        CARRIER_BASE_URL=https://api.example-shipping.com
 *        CARRIER_API_KEY=xxxxxxxx
 *        CARRIER_ACCOUNT_ID=....   (لو مطلوب)
 *   2) عدّل الدالتين تحت (createShipment / getStatus) بحيث:
 *        - المسار (endpoint) يطابق توثيق شركة الشحن
 *        - شكل البيانات المرسلة (body) يطابق المطلوب منهم
 *        - استخراج رقم الشحنة والحالة من ردّهم (mapping)
 *
 *  باقي التطبيق مش محتاج أي تعديل — بيستدعي createShipment / getStatus
 *  بنفس الطريقة أيًا كان المزوّد.
 */

const c = config.shipping.carrier;

export const carrierProvider = {
  name: 'carrier',
  label: c.name || 'شركة الشحن',
  get configured() {
    return Boolean(c.baseUrl && c.apiKey);
  },

  _headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${c.apiKey}`, // عدّلها لو بيستخدموا هيدر تاني (مثلاً x-api-key)
    };
  },

  /** إنشاء شحنة عند شركة الشحن */
  async createShipment(order) {
    if (!this.configured) {
      throw new Error(
        'إعدادات شركة الشحن ناقصة — املأ CARRIER_BASE_URL و CARRIER_API_KEY في ملف .env',
      );
    }

    // ===== عدّل من هنا حسب توثيق شركة الشحن =====
    const url = `${c.baseUrl.replace(/\/$/, '')}/shipments`; // ← endpoint إنشاء الشحنة
    const payload = {
      account_id: c.accountId || undefined,
      reference: order.code,
      cod_amount: order.cod_amount,
      payment_type: order.payment_type,
      recipient: {
        name: order.recipient_name,
        phone: order.recipient_phone,
        city: order.city,
        address: order.dropoff_address,
      },
      pickup_address: order.pickup_address,
      package: {
        description: order.package_desc,
        weight: order.weight,
      },
      notes: order.notes,
    };

    const resp = await fetch(url, {
      method: 'POST',
      headers: this._headers(),
      body: JSON.stringify(payload),
    });
    const data = await safeJson(resp);
    if (!resp.ok) {
      throw new Error(
        `شركة الشحن رفضت الطلب (HTTP ${resp.status}): ${data?.message || 'خطأ غير معروف'}`,
      );
    }

    // ===== استخرج رقم الشحنة من ردّهم (عدّل اسم الحقل) =====
    const carrierRef =
      data.tracking_number || data.awb || data.id || data.shipment_id;
    return {
      carrierRef: String(carrierRef),
      carrierName: c.name,
      status: mapCarrierStatus(data.status) || 'registered',
      raw: data,
    };
  },

  /** جلب حالة الشحنة من شركة الشحن */
  async getStatus(carrierRef) {
    if (!this.configured) return null;

    // ===== عدّل endpoint التتبّع =====
    const url = `${c.baseUrl.replace(/\/$/, '')}/shipments/${encodeURIComponent(carrierRef)}`;
    const resp = await fetch(url, { headers: this._headers() });
    const data = await safeJson(resp);
    if (!resp.ok) return null;

    return {
      status: mapCarrierStatus(data.status) || null,
      raw: data,
    };
  },
};

async function safeJson(resp) {
  try {
    return await resp.json();
  } catch {
    return null;
  }
}

/**
 * تحويل حالة شركة الشحن لحالة التطبيق عندنا.
 * عدّل المفاتيح (الشمال) لتطابق الكلمات اللي شركة الشحن بتبعتها،
 * والقيم (اليمين) من حالات التطبيق:
 *   new | registered | picked_up | in_transit | out_for_delivery
 *   | delivered | returned | cancelled
 */
function mapCarrierStatus(raw) {
  if (!raw) return null;
  const map = {
    created: 'registered',
    registered: 'registered',
    picked_up: 'picked_up',
    pickedup: 'picked_up',
    in_transit: 'in_transit',
    intransit: 'in_transit',
    out_for_delivery: 'out_for_delivery',
    delivered: 'delivered',
    returned: 'returned',
    cancelled: 'cancelled',
    canceled: 'cancelled',
  };
  return map[String(raw).toLowerCase()] || null;
}
