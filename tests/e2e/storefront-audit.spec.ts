import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`storefront journey at ${width}px`, async ({ page }) => {
    test.setTimeout(120000);
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    const failures: number[] = [];
    let consoleErrors = 0;
    page.on('pageerror', error => errors.push(error.name));
    page.on('console', msg => { if (msg.type() === 'error') consoleErrors++; });
    page.on('response', r => {
      if (new URL(r.url()).origin === new URL(page.url()).origin && r.status() >= 500) failures.push(r.status());
    });
    const check = async (path: string) => {
      const response = await page.goto(path, { waitUntil: 'domcontentloaded' });
      expect(response?.status()).toBe(200);
      await expect(page.locator('main').first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1);
    };
    await check('/');
    await check('/shop');
    const product = page.locator('a[href^="/product/"]').first();
    await expect(product).toBeAttached();
    const path = await product.getAttribute('href');
    if (!path) throw new Error('No product link');
    await check(path);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('main img').first()).toBeAttached();
    await check('/cart');
    console.log({ width, consoleErrors, errors, failures });
    expect(errors).toEqual([]);
    expect(failures).toEqual([]);
  });
}

test('unconfirmed payment stays pending after polling ends', async ({ page }) => {
  await page.route('**/api/payments/status?*', route => route.fulfill({ json: { success: true, paymentStatus: 'pending' } }));
  await page.goto('/checkout/failed?reason=verification_failed&order_id=sample');
  await expect(page.getByRole('heading', { name: /payment status pending/i })).toBeVisible({ timeout: 20000 });
  await expect(page.getByText(/no charges were made/i)).toHaveCount(0);
  await expect(page.getByRole('link', { name: /check my orders/i })).toBeVisible();
});

test('guest can select an available variant and keep it in the cart', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/shop');
  await expect(page.locator('a[href^="/product/"]').first()).toBeAttached();
  const paths = await page.locator('a[href^="/product/"]').evaluateAll(links =>
    Array.from(new Set(links.map(link => link.getAttribute('href')))).slice(0, 5));
  for (const path of paths) {
    if (!path) continue;
    await page.goto(path);
    await expect(page.locator('#size-selector')).toBeVisible();
    const color = page.locator('[role="radio"][id^="color-"]:not([disabled])').first();
    if (await color.count()) {
      const colorId = await color.getAttribute('id');
      await page.locator('label[for="' + colorId + '"]').first().click();
      await expect(color).toHaveAttribute('aria-checked', 'true');
    }
    const size = page.locator('[role="radio"][id^="size-"]:not([disabled])').first();
    if (!(await size.count())) continue;
    const id = await size.getAttribute('id');
    await page.locator('label[for="' + id + '"]').first().click();
    await expect(size).toHaveAttribute('aria-checked', 'true');
    await page.getByRole('button', { name: /add to cart/i }).first().click();
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem('rootloom_guest_cart') || '[]').length)).toBe(1);
    await page.goto('/cart');
    await expect(page.locator('main').first()).toContainText(/total amount/i);
    return;
  }
  test.skip(true, 'No available variant in the first five catalogue entries');
});
