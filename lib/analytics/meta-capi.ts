import 'server-only';

import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { buildPurchaseEvent } from './purchase';
import { META_PIXEL_ID } from './meta-pixel-id';
import { SEO_SITE_URL } from '@/lib/seo/site-url';

const GRAPH_API_VERSION = 'v25.0';
const REQUEST_TIMEOUT_MS = 5000;

/** What Meta needs from the shopper's browser to match a server event to an ad click. */
export type MetaBrowserContext = {
  fbp?: string;
  fbc?: string;
  ip?: string;
  userAgent?: string;
};

type MetaServerEvent = {
  name: 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'Purchase';
  /** Must equal the browser event's eventID, so Meta counts the pair once. */
  id: string;
  sourceUrl: string;
  userData: Record<string, unknown>;
  customData: Record<string, unknown>;
};

export function isMetaCapiEnabled() {
  return Boolean(process.env.META_CAPI_ACCESS_TOKEN);
}

export function readMetaBrowserContext(req: {
  headers: { get(name: string): string | null };
  cookies: { get(name: string): { value: string } | undefined };
}): MetaBrowserContext {
  return {
    fbp: req.cookies.get('_fbp')?.value,
    fbc: req.cookies.get('_fbc')?.value,
    ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
    userAgent: req.headers.get('user-agent') || undefined,
  };
}

/** Meta requires personal details to be trimmed, lower-cased and SHA-256 hashed. */
export function hashForMeta(value?: string | null) {
  const normalized = value?.trim().toLowerCase();
  return normalized ? createHash('sha256').update(normalized).digest('hex') : undefined;
}

/** Digits only with country code; bare 10-digit numbers are Indian mobiles. */
export function normalizePhoneForMeta(phone?: string | null) {
  const digits = (phone || '').replace(/\D/g, '').replace(/^0+/, '');
  return digits.length === 10 ? `91${digits}` : digits;
}

export function browserUserData(context: MetaBrowserContext) {
  return {
    fbp: context.fbp,
    fbc: context.fbc,
    client_ip_address: context.ip,
    client_user_agent: context.userAgent,
  };
}

/** Never throws: tracking must not affect a shopper or an order. */
export async function sendMetaServerEvent(event: MetaServerEvent) {
  const accessToken = process.env.META_CAPI_ACCESS_TOKEN;
  if (!accessToken) return false;

  try {
    const response = await fetch(`https://graph.facebook.com/${GRAPH_API_VERSION}/${META_PIXEL_ID}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        access_token: accessToken,
        ...(process.env.META_CAPI_TEST_EVENT_CODE ? { test_event_code: process.env.META_CAPI_TEST_EVENT_CODE } : {}),
        data: [{
          event_name: event.name,
          event_id: event.id,
          event_time: Math.floor(Date.now() / 1000),
          action_source: 'website',
          event_source_url: event.sourceUrl,
          user_data: event.userData,
          custom_data: event.customData,
        }],
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.json().catch(() => null);
      console.error(`[Meta CAPI] ${event.name} rejected`, response.status, body?.error?.message);
    } else if (event.name === 'Purchase') {
      // Only sales are logged, so each order can be checked without filling the logs.
      console.info(`[Meta CAPI] Purchase accepted ${event.id}`);
    }
    return response.ok;
  } catch (error) {
    console.error(`[Meta CAPI] ${event.name} failed`, error instanceof Error ? error.message : error);
    return false;
  }
}

/**
 * Reports a confirmed order. Both the browser confirmation and the Razorpay webhook may call this
 * for one order; Meta drops the repeats because the event id is always the order number.
 */
export async function sendMetaPurchase(supabase: SupabaseClient, orderId: string, browser?: MetaBrowserContext) {
  if (!isMetaCapiEnabled()) return false;

  try {
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select(`
        id, user_id, order_number, status, payment_status, payment_id, total, shipping_cost, coupon_code,
        shipping_address:addresses(phone, city, postal_code),
        order_items(product_id, quantity, price)
      `)
      .eq('id', orderId)
      .single() as { data: any; error: any };

    const purchase = buildPurchaseEvent(order, order?.user_id);
    if (!purchase) {
      console.warn(
        `[Meta CAPI] Purchase skipped ${order?.order_number || orderId}`,
        orderError?.message || `status=${order?.status} payment_status=${order?.payment_status}`,
      );
      return false;
    }

    const [{ data: account }, context] = await Promise.all([
      supabase.auth.admin.getUserById(order.user_id),
      browser ?? loadCheckoutContext(supabase, orderId),
    ]);
    const address = Array.isArray(order.shipping_address) ? order.shipping_address[0] : order.shipping_address;
    const { transaction_id, value, currency, items } = purchase.ecommerce;

    return await sendMetaServerEvent({
      name: 'Purchase',
      id: transaction_id,
      sourceUrl: `${SEO_SITE_URL}/checkout/success`,
      userData: {
        ...browserUserData(context),
        em: hashForMeta(account?.user?.email),
        ph: hashForMeta(normalizePhoneForMeta(address?.phone || account?.user?.phone)),
        ct: hashForMeta(address?.city?.replace(/[^\p{L}]/gu, '')),
        zp: hashForMeta(address?.postal_code?.replace(/\s/g, '')),
        country: hashForMeta('in'),
        external_id: hashForMeta(order.user_id),
      },
      customData: {
        order_id: transaction_id,
        value,
        currency,
        content_ids: items.map((item) => item.item_id),
        contents: items.map((item) => ({ id: item.item_id, quantity: item.quantity, item_price: item.price })),
        num_items: items.reduce((sum, item) => sum + item.quantity, 0),
      },
    });
  } catch (error) {
    console.error('[Meta CAPI] Purchase could not be prepared', error instanceof Error ? error.message : error);
    return false;
  }
}

/** The webhook comes from Razorpay, so the shopper's details are the ones saved when checkout began. */
async function loadCheckoutContext(supabase: SupabaseClient, orderId: string): Promise<MetaBrowserContext> {
  const { data } = await supabase
    .from('payments' as any)
    .select('metadata')
    .eq('order_id', orderId)
    .order('created_at', { ascending: false })
    .limit(1) as { data: any };
  return data?.[0]?.metadata?.meta_browser_context || {};
}
