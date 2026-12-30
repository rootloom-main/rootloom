import { serverFailure } from '@/lib/server-failure';
import { NextRequest, NextResponse } from 'next/server';
import { createSSRClient } from '@/lib/utils/auth';
import { createAdminClient } from '@/lib/supabase/admin';
import { PaymentService } from '@/lib/payments/service';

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
    const providerOrderId = body?.razorpay_order_id || body?.providerOrderId;
    const providerPaymentId = body?.razorpay_payment_id || body?.providerPaymentId || null;
    if (typeof providerOrderId !== 'string' || !providerOrderId.trim() || providerOrderId.length > 128 ||
        (providerPaymentId !== null && (typeof providerPaymentId !== 'string' || providerPaymentId.length > 128))) {
      return NextResponse.json({ success: false, message: 'Invalid payment details' }, { status: 400 });
    }
    const service = new PaymentService(createAdminClient() as any);
    const result = await service.recordFailure({
      providerOrderId,
      providerPaymentId,
      reason: 'browser_payment_failed',
      userId: user.id,
    });

    if (!result) return NextResponse.json({ success: false, message: 'Payment not found' }, { status: 404 });
    return NextResponse.json({ success: true, orderId: result.orderId });
  } catch {
    return serverFailure('payments.failure_record_unavailable', 'Unable to record payment failure');
  }
}
