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

/**
 * content_type is left out on purpose: our ids are product ids, which are group ids in the product feed.
 * Without a type, Meta matches the id to both single products and groups.
 */
export function buildMetaCustomData(items: FunnelItem[]) {
  const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return {
    value: Math.round(total * 100) / 100,
    currency: 'INR',
    content_ids: items.map((item) => item.id),
    contents: items.map((item) => ({ id: item.id, quantity: item.quantity, item_price: item.price })),
    num_items: items.reduce((sum, item) => sum + item.quantity, 0),
  };
}

/** Sends the server copy, which still arrives when a browser blocks the Pixel. */
function sendToServer(event: FunnelEvent, eventId: string, items: FunnelItem[]) {
  const body = JSON.stringify({ event, eventId, items, path: window.location.pathname });
  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    fetch('/api/meta-events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  };
  // On a first visit the Pixel needs a moment to set _fbp, which Meta uses to recognise the shopper.
  if (document.cookie.includes('_fbp=')) {
    send();
  } else {
    setTimeout(send, 1500);
    window.addEventListener('pagehide', send, { once: true });
  }
}

/** Item ids are product ids, matching the purchase events, so the steps of one sale can be linked. */
export function trackFunnelEvent(event: FunnelEvent, items: FunnelItem[]) {
  if (typeof window === 'undefined' || items.length === 0) return;
  const metaData = buildMetaCustomData(items);

  sendGa4Event(GA4_EVENT_NAMES[event], {
    currency: 'INR',
    value: metaData.value,
    items: items.map((item) => ({
      item_id: item.id,
      item_name: item.name || 'Product',
      price: item.price,
      quantity: item.quantity,
    })),
  });

  // The shared id lets Meta count the browser and server copies as one event.
  const eventId = `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
  // fbq is missing when an ad blocker removes the Pixel.
  (window as TrackingWindow).fbq?.('track', event, metaData, { eventID: eventId });
  sendToServer(event, eventId, items);
}
