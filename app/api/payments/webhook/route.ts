import { serverFailure } from '@/lib/server-failure';
import { after, NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { PaymentService } from '@/lib/payments/service';
import { getPaymentProvider } from '@/lib/payments/providers';
import { sendMetaPurchase } from '@/lib/analytics/meta-capi';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('x-razorpay-signature') || '';
    const provider = getPaymentProvider();

    if (!provider.verifyWebhook(rawBody, signature)) {
      return NextResponse.json({ success: false, message: 'Invalid signature' }, { status: 400 });
    }

    let event;
    try {
      event = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ success: false, message: 'Invalid event' }, { status: 400 });
    }
    if (typeof event?.event !== 'string' || !event.event) {
      return NextResponse.json({ success: false, message: 'Missing event type' }, { status: 400 });
    }
    const paymentEntity = event?.payload?.payment?.entity;
    const providerOrderId = paymentEntity?.order_id || event?.payload?.order?.entity?.id;

    const isCapture = ['payment.captured', 'order.paid'].includes(event.event);
    const isFailure = event.event === 'payment.failed';
    if (!isCapture && !isFailure) {
      return NextResponse.json({ success: true });
    }

    if (typeof providerOrderId !== 'string' || !providerOrderId ||
        (isCapture && (typeof paymentEntity?.id !== 'string' || !paymentEntity.id))) {
      return NextResponse.json({ success: false, message: 'Missing payment reference' }, { status: 400 });
    }

    const adminSupabase = createAdminClient() as any;
    const service = new PaymentService(adminSupabase);

    if (isCapture) {
      const order = await service.finalizePayment({
        providerOrderId,
        providerPaymentId: paymentEntity.id,
        signature: '',
        source: 'webhook',
      });
      after(() => sendMetaPurchase(adminSupabase, order.orderId));
    } else {
      const result = await service.recordFailure({
        providerOrderId,
        providerPaymentId: paymentEntity?.id || null,
        reason: 'webhook_payment_failed',
      });
      if (!result) return serverFailure('payments.failure_unmatched', 'Payment record unavailable', 503);
    }

    return NextResponse.json({ success: true });
  } catch {
    return serverFailure('payments.webhook_failed', 'Webhook processing failed');
  }
}
