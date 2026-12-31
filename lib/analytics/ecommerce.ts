import { GA4_MEASUREMENT_ID } from './purchase';

export type FunnelItem = { id: string; name?: string; quantity: number; price: number };

/** Meta standard event -> GA4 recommended event. Purchase is sent from the checkout success page. */
const GA4_EVENT_NAMES = {
  ViewContent: 'view_item',
  AddToCart: 'add_to_cart',
  InitiateCheckout: 'begin_checkout',
} as const;

export type FunnelEvent = keyof typeof GA4_EVENT_NAMES;

type TrackingWindow = Window & { dataLayer?: unknown[]; fbq?: (...args: unknown[]) => void };

/** Sends an event straight to GA4, so do not add a GTM tag for the same event. */
export function sendGa4Event(name: string, params: Record<string, unknown>) {
  const w = window as TrackingWindow;
  const dataLayer = (w.dataLayer = w.dataLayer || []);
  // Google only recognises gtag commands pushed as an `arguments` object, not as an array.
  function gtag(..._args: unknown[]) {
    dataLayer.push(arguments);
  }
  gtag('event', name, { send_to: GA4_MEASUREMENT_ID, ...params });
}

/** Item ids are product ids, matching the purchase events, so the steps of one sale can be linked. */
export function trackFunnelEvent(event: FunnelEvent, items: FunnelItem[]) {
  if (typeof window === 'undefined' || items.length === 0) return;
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const value = Math.round(total * 100) / 100;

  sendGa4Event(GA4_EVENT_NAMES[event], {
    currency: 'INR',
    value,
    items: items.map((item) => ({
      item_id: item.id,
      item_name: item.name || 'Product',
      price: item.price,
      quantity: item.quantity,
    })),
  });

  // fbq is missing when an ad blocker removes the Pixel.
  (window as TrackingWindow).fbq?.('track', event, {
    value,
    currency: 'INR',
    content_type: 'product',
    content_ids: items.map((item) => item.id),
    contents: items.map((item) => ({ id: item.id, quantity: item.quantity, item_price: item.price })),
    num_items: items.reduce((sum, item) => sum + item.quantity, 0),
  });
}
