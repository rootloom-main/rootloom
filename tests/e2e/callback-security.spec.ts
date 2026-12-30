import { expect, test } from '@playwright/test';

test('callback without credentials returns to the local auth error page', async ({ request }) => {
  const result = await request.get('/auth/callback?next=/account', { maxRedirects: 0 });
  expect(result.status()).toBe(307);
  const target = new URL(result.headers().location, result.url());
  expect(['localhost', '127.0.0.1']).toContain(target.hostname);
  expect(target.pathname).toBe('/auth/auth-code-error');
});
