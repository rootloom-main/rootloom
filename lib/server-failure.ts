import { NextResponse } from 'next/server';

// Only pass constant event names and safe counters. Provider exceptions may include PII.
export function serverFailure(event: string, message: string, status: 500 | 502 | 503 = 500,
    counts: Record<string, number> = {}) {
    const requestId = crypto.randomUUID();
    console.error({ event, status, requestId, ...counts });
    return NextResponse.json({ success: false, error: message, message, requestId, ...counts }, {
        status, headers: { 'Cache-Control': 'no-store', 'X-Request-Id': requestId },
    });
}
