/** GA4 property loaded by the site's GTM container. */
export const GA4_MEASUREMENT_ID = 'G-WM7TSW3FQP';

export type PurchaseEvent = {
  event: 'purchase';
  payment_type: 'cod' | 'online';
  ecommerce: {
    transaction_id: string;
    value: number;
    shipping: number;
    currency: 'INR';
    coupon?: string;
    items: Array<{
      item_id: string;
      item_name: string;
      item_variant?: string;
      price: number;
      quantity: number;
    }>;
  };
};

const first = (value: any) => (Array.isArray(value) ? value[0] : value);

/**
 * Builds the GA4 purchase event, or null when the order must not count as a sale:
 * viewed by someone other than its owner, cancelled, or an online order that is not paid yet.
 * COD orders stay `pending` until delivery, so they are recognised by their COD_ payment id.
 */
export function buildPurchaseEvent(order: any, userId?: string | null): PurchaseEvent | null {
  if (!order || !userId || order.user_id !== userId || order.status === 'cancelled') return null;

  const isCod = String(order.payment_id || '').startsWith('COD_');
  if (order.payment_status !== 'completed' && !(isCod && order.payment_status === 'pending')) return null;

  return {
    event: 'purchase',
    payment_type: isCod ? 'cod' : 'online',
    ecommerce: {
      transaction_id: order.order_number,
      value: Number(order.total) || 0,
      shipping: Number(order.shipping_cost) || 0,
      currency: 'INR',
      ...(order.coupon_code ? { coupon: order.coupon_code } : {}),
      items: (order.order_items || []).map((item: any) => {
        const variant = first(item.variant);
        const itemVariant = [variant?.color, variant?.size].filter(Boolean).join(' / ');
        return {
          item_id: item.product_id,
          item_name: first(item.product)?.name || 'Product',
          ...(itemVariant ? { item_variant: itemVariant } : {}),
          price: Number(item.price) || 0,
          quantity: Number(item.quantity) || 1,
        };
      }),
    },
  };
}
