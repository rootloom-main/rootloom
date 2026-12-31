import { after, NextRequest, NextResponse } from 'next/server';
import { browserUserData, isMetaCapiEnabled, readMetaBrowserContext, sendMetaServerEvent } from '@/lib/analytics/meta-capi';
import { buildMetaCustomData, type FunnelItem } from '@/lib/analytics/ecommerce';

export const runtime = 'nodejs';

const EVENTS = ['ViewContent', 'AddToCart', 'InitiateCheckout'] as const;
const MAX_BODY_LENGTH = 20_000;
const MAX_ITEMS = 50;

function parseItems(value: unknown): FunnelItem[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_ITEMS) return null;
  const items = value.map((item) => ({
    id: String(item?.id || '').slice(0, 100),
    quantity: Number(item?.quantity),
    price: Number(item?.price),
  }));
  const valid = items.every((item) =>
    item.id && Number.isInteger(item.quantity) && item.quantity > 0 && Number.isFinite(item.price) && item.price >= 0);
  return valid ? items : null;
}

/** Server copy of the browser's funnel events. Purchase is excluded: it is only sent from confirmed orders. */
export async function POST(req: NextRequest) {
  if (!isMetaCapiEnabled()) return new NextResponse(null, { status: 204 });

  const invalid = () => NextResponse.json({ success: false }, { status: 400 });
  try {
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
    const origin = req.headers.get('origin');
    if (!origin || new URL(origin).host !== host) return invalid();

    const raw = await req.text();
    if (raw.length > MAX_BODY_LENGTH) return invalid();
    const body = JSON.parse(raw);

    const name = EVENTS.find((event) => event === body?.event);
    const items = parseItems(body?.items);
    const path = typeof body?.path === 'string' && body.path.startsWith('/') ? body.path.slice(0, 500) : '/';
    if (!name || !items || typeof body.eventId !== 'string' || !/^[\w-]{8,64}$/.test(body.eventId)) return invalid();

    const context = readMetaBrowserContext(req);
    after(() => sendMetaServerEvent({
      name,
      id: body.eventId,
      sourceUrl: `${origin}${path}`,
      userData: browserUserData(context),
      customData: buildMetaCustomData(items),
    }));
    return new NextResponse(null, { status: 204 });
  } catch {
    return invalid();
  }
}
