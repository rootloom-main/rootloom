'use client';

import { useEffect, useRef } from 'react';
import { useCart } from '@/components/providers/cart-provider';
import { captureEvent } from '@/lib/analytics/capture';
import { GA4_MEASUREMENT_ID, type PurchaseEvent } from '@/lib/analytics/purchase';

export function SuccessAnalytics({
    recoveredVia,
    retryCount,
    productIds = [],
    purchaseEvent = null
}: {
    recoveredVia?: string;
    retryCount?: string;
    productIds?: string[];
    purchaseEvent?: PurchaseEvent | null;
}) {
    const { refreshCart } = useCart();
    const hasSyncedCart = useRef(false);
    const hasLoggedConversions = useRef(false);
    const hasPushedPurchase = useRef(false);

    useEffect(() => {
        if (hasSyncedCart.current) {
            return;
        }
        hasSyncedCart.current = true;
        sessionStorage.removeItem('rootloom_buy_now_item');
        refreshCart({ broadcast: true }).catch((error) => {
            console.error('Failed to refresh cart after checkout success:', error);
        });
    }, [refreshCart]);

    useEffect(() => {
        if (!recoveredVia) {
            return;
        }

        const payload = {
            recovered_via: recoveredVia,
            retry_count: Number(retryCount || '0') || 0,
        };

        if (recoveredVia === 'retry') {
            captureEvent('checkout_recovered_after_retry', payload);
        }

        if (recoveredVia === 'browser_switch') {
            captureEvent('checkout_recovered_after_browser_switch', payload);
        }
    }, [recoveredVia, retryCount]);

    // Send the purchase to GA4 once per order, even if this page is refreshed or reopened.
    // This goes straight to the GA4 property loaded by GTM, so do not add a GA4 purchase tag in GTM too.
    useEffect(() => {
        if (!purchaseEvent || hasPushedPurchase.current) {
            return;
        }
        hasPushedPurchase.current = true;

        const storageKey = `rootloom_purchase_tracked_${purchaseEvent.ecommerce.transaction_id}`;
        try {
            if (localStorage.getItem(storageKey)) return;
            localStorage.setItem(storageKey, '1');
        } catch {
            // Storage can be blocked; GA4 also de-duplicates by transaction_id.
        }

        const w = window as Window & { dataLayer?: unknown[] };
        const dataLayer = (w.dataLayer = w.dataLayer || []);
        // Google only recognises gtag commands pushed as an `arguments` object, not as an array.
        function gtag(..._args: unknown[]) {
            // eslint-disable-next-line prefer-rest-params
            dataLayer.push(arguments);
        }
        gtag('event', purchaseEvent.event, {
            send_to: GA4_MEASUREMENT_ID,
            payment_type: purchaseEvent.payment_type,
            ...purchaseEvent.ecommerce,
        });
    }, [purchaseEvent]);

    // Track search-to-purchase conversions
    useEffect(() => {
        if (hasLoggedConversions.current || !productIds || productIds.length === 0) {
            return;
        }
        hasLoggedConversions.current = true;

        const lastQuery = localStorage.getItem('lastSearchQuery');
        if (!lastQuery) return;

        // Post purchase conversions for each product
        Promise.all(
            productIds.map(productId =>
                fetch('/api/search/click', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        query: lastQuery,
                        productId,
                        isPurchase: true
                    })
                })
            )
        ).then(() => {
            // Clean up query after logging conversion
            localStorage.removeItem('lastSearchQuery');
        }).catch(err => {
            console.error('Failed to log search purchases:', err);
        });
    }, [productIds]);

    return null;
}
