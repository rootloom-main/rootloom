import { serverFailure } from '@/lib/server-failure';
import { processNextJob } from '@/lib/jobs';
import { NextResponse } from 'next/server';
import { verifyCronRequest } from '@/lib/cron-auth';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
    try {
        const cronAuth = verifyCronRequest(request);
        if (!cronAuth.ok) {
            return cronAuth.response;
        }

        const result = await processNextJob();
        if (result && 'retryAt' in result && result.retryAt) {
            return serverFailure('jobs.retry_scheduled', 'Job retry scheduled', 503);
        }
        if (result?.failed) {
            return serverFailure('jobs.failed', 'Job processing failed');
        }

        return NextResponse.json({ success: true });
    } catch {
        return serverFailure('jobs.exception', 'Job processing failed');
    }
}
