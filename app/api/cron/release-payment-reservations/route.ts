import { serverFailure } from '@/lib/server-failure';
import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { releasePaymentInventory } from '@/lib/payments/reservations';
import { verifyCronRequest } from '@/lib/cron-auth';
import { PAYMENT_RESERVATION_BATCH_SIZE } from '@/lib/utils/cpu-batch-limits';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    const cronAuth = verifyCronRequest(request);
    if (!cronAuth.ok) {
        return cronAuth.response;
    }

    try {
        return await releaseExpired();
    } catch {
        return serverFailure('reservations.exception', 'Reservation cleanup failed');
    }
}

async function releaseExpired() {
    const supabase = createAdminClient();
    const nowIso = new Date().toISOString();

    const { data: stalePayments, error } = await (supabase
        .from('payments' as any)
        .select('id, status, cart_snapshot, metadata')
        .eq('status', 'pending')
        .lt('metadata->>reservation_expires_at', nowIso)
        .order('metadata->>reservation_expires_at', { ascending: true })
        .limit(PAYMENT_RESERVATION_BATCH_SIZE) as any);

    if (error) {
        return serverFailure('reservations.query_failed', 'Failed to load stale payments');
    }

    let released = 0;
    let failed = 0;

    for (const payment of stalePayments || []) {
        try {
            const didRelease = await releasePaymentInventory(
                supabase as any,
                payment,
                'reservation_expired'
            );

            if (didRelease) {
                released += 1;
            }
        } catch {
            failed += 1;
        }
    }

    if (failed) {
        return serverFailure('reservations.partial_failure', 'Reservation cleanup incomplete', 500, { released, failed });
    }
    return NextResponse.json({ success: true, released, failures: [] });
}
