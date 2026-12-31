import { serverFailure } from '@/lib/server-failure';
import { after, NextRequest, NextResponse } from 'next/server';
import { createSSRClient } from '@/lib/utils/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { PaymentService } from '@/lib/payments/service';
import { checkRateLimit } from '@/lib/rate-limit';
import { readMetaBrowserContext, sendMetaPurchase } from '@/lib/analytics/meta-capi';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const { success } = await checkRateLimit(`payment-verify:${ip}`);
    if (!success) {
      return NextResponse.json({ success: false, message: 'Too many requests' }, { status: 429 });
    }

    const authSupabase = await createSSRClient();
    const {
      data: { user },
    } = await authSupabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json().catch(() => null);
    const providerOrderId = body?.razorpay_order_id || body?.providerOrderId;
    const providerPaymentId = body?.razorpay_payment_id || body?.providerPaymentId;
    const signature = body?.razorpay_signature || body?.signature;
    if (![providerOrderId, providerPaymentId, signature].every(v => typeof v === 'string' && v.length > 0 && v.length <= 128)) {
      return NextResponse.json({ success: false, message: 'Invalid payment details' }, { status: 400 });
    }
    const adminSupabase = createAdminClient() as any;
    const service = new PaymentService(adminSupabase);
    const order = await service.finalizePayment({
      providerOrderId, providerPaymentId, signature,
      userId: user.id,
      source: 'browser',
    });

    const browserContext = readMetaBrowserContext(req);
    after(() => sendMetaPurchase(adminSupabase, order.orderId, browserContext));

    return NextResponse.json({ success: true, order });
  } catch (error) {
    if (error instanceof Error && error.message === 'Payment has not been completed') {
      return NextResponse.json({ success: false, message: 'Payment not yet captured' }, { status: 409 });
    }
    if (error instanceof Error && ['Invalid payment signature', 'Payment order mismatch', 'Payment attempt not found', 'Payment amount mismatch'].includes(error.message)) {
      return NextResponse.json({ success: false, message: 'Payment verification failed' }, { status: 400 });
    }
    return serverFailure('payments.verify_failed', 'Payment verification unavailable');
  }
}
