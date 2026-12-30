import { test, expect } from '@playwright/test';

test.describe('Cron route security', () => {
  test('does not execute cron routes for public requests', async ({ request }) => {
    const response = await request.get('/api/cron/release-payment-reservations');

    expect(response.status()).toBe(401);
    expect(response.headers()['cache-control']).toContain('no-store');
  });
});
