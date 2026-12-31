import { config } from '../config.js';
import { manualProvider } from './manual.provider.js';
import { carrierProvider } from './carrier.provider.js';
import { jtProvider } from './jt.provider.js';

/**
 * طبقة واحدة بتختار مزوّد الشحن حسب الإعداد SHIPPING_PROVIDER.
 * أي مزوّد لازم يوفّر: name, label, configured, createShipment(order), getStatus(ref)
 */
const providers = {
  manual: manualProvider,
  carrier: carrierProvider,
  jt: jtProvider,
};

export function getShippingProvider() {
  return providers[config.shipping.provider] || manualProvider;
}

export function shippingInfo() {
  const p = getShippingProvider();
  return { provider: p.name, label: p.label, configured: p.configured, portal_url: p.portalUrl || null };
}
