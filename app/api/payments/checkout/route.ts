import { NextRequest, NextResponse } from 'next/server';
import { createSSRClient } from '@/lib/utils/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { CouponValidationError, PaymentService } from '@/lib/payments/service';
import { serverFailure } from '@/lib/server-failure';
import { isMetaCapiEnabled, readMetaBrowserContext } from '@/lib/analytics/meta-capi';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const authSupabase = await createSSRClient();
    const {
      data: { user },
    } = await authSupabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, message: 'Invalid checkout details' }, { status: 400 });
    }
    const checkoutSource = body.checkoutSource === 'BUY_NOW' ? 'BUY_NOW' : 'CART';
    const service = new PaymentService(createAdminClient() as any);
    const checkout = await service.startCheckout({
      user,
      addressId: body.addressId,
      selectedItemIds: Array.isArray(body.selectedItemIds) ? body.selectedItemIds : undefined,
      couponCode: body.couponCode || undefined,
      orderId: body.orderId || undefined,
      checkoutSource,
      buyNowItem: checkoutSource === 'BUY_NOW' ? body.buyNowItem : undefined,
      metaBrowserContext: isMetaCapiEnabled() ? readMetaBrowserContext(req) : undefined,
    });

    return NextResponse.json({ success: true, checkout });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (error instanceof CouponValidationError) {
      return NextResponse.json({ success: false, message: 'Please check your coupon and try again.' }, { status: 400 });
    }
    if (message.startsWith('Not enough stock')) {
      return NextResponse.json({ success: false, message: 'Not enough stock. Please review your cart.' }, { status: 409 });
    }
    if (['Order not found', 'This order has already been paid.', 'This order has been cancelled.',
      'This order has expired.', 'No selected items found in cart', 'Product variant not found or unavailable',
      'Address is required', 'Shipping address does not belong to user', 'Buy Now item is required',
      'Invalid Buy Now item', 'Buy Now item does not match the selected product'].includes(message)) {
      return NextResponse.json({ success: false, message }, { status: 400 });
    }
    return serverFailure('payments.checkout_failed', 'Unable to start payment');
  }
}
