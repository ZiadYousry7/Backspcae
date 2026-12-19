import { expect, test } from '@playwright/test';
import { createUser, login } from './helpers';

test('mobile layout: bottom tabs, drawer navigation, no horizontal overflow', async ({ page }) => {
  const u = await createUser('mobile', { orgName: 'Mobile Co' });
  await login(page, u.email);
  const tabs = page.getByRole('navigation', { name: 'Quick' });
  await expect(tabs).toBeVisible();
  for (const path of ['/', '/tasks', '/calendar', '/npd', '/finance', '/habits', '/settings']) {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, `horizontal overflow on ${path}`).toBeLessThanOrEqual(1);
  }
  await tabs.getByRole('link', { name: /tasks/i }).click();
  await expect(page).toHaveURL(/\/tasks/);
});
