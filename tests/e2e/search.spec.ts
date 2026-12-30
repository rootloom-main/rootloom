import { expect, test } from '@playwright/test';

test('desktop search submits a query and shows its results heading', async ({ page }) => {
  await page.goto('/');
  // The search field rotates its placeholder as suggestions change.
  const input = page.locator('header').getByRole('textbox');
  await input.fill('Silk');
  await input.press('Enter');
  await expect(page).toHaveURL(/\/search\?q=Silk/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/results for.*Silk/i);
});
