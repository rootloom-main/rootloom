import { serverFailure } from '@/lib/server-failure';
import { NextRequest, NextResponse } from 'next/server';
import { createSSRClient } from '@/lib/utils/auth';
import { createAdminClient } from '@/lib/supabase/admin';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const orderId = searchParams.get('order_id');

    if (!orderId) {
      return NextResponse.json({ success: false, error: 'Order ID is required' }, { status: 400 });
    }

    const authSupabase = await createSSRClient();
    const {
      data: { user },
    } = await authSupabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ success: false, error: 'Unauthorized' }, { status: 401 });
    }

    const supabase = createAdminClient() as any;
    const { data: order, error } = await supabase
      .from('orders')
      .select('payment_status, order_number')
      .eq('id', orderId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (error) return serverFailure('payments.status_failed', 'Payment status unavailable');
    if (!order) {
      return NextResponse.json({ success: false, error: 'Order not found' }, { status: 404 });
    }


    return NextResponse.json({
      success: true,
      paymentStatus: order.payment_status,
      orderNumber: order.order_number,
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch {
    return serverFailure('payments.status_exception', 'Payment status unavailable');
  }
}
