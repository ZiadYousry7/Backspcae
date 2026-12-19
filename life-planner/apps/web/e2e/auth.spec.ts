import { expect, test } from '@playwright/test';
import { PASSWORD, uniqueEmail, waitSynced } from './helpers';

const MAILPIT = 'http://127.0.0.1:54324';

test('sign up with email confirmation, then sign in and out', async ({ page, request }) => {
  const email = uniqueEmail('signup');
  await page.goto('/signup');
  await page.getByLabel('Full name').fill('Sara Signup');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('weak');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/at least 8|uppercase|digit/i).first()).toBeVisible(); // password policy enforced
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText(/check your email|confirm/i).first()).toBeVisible();

  // read the confirmation email from the local Mailpit inbox
  let link = '';
  await expect.poll(async () => {
    const list = await (await request.get(`${MAILPIT}/api/v1/search?query=to:${encodeURIComponent(email)}`)).json();
    if (!list.messages?.length) return '';
    const msg = await (await request.get(`${MAILPIT}/api/v1/message/${list.messages[0].ID}`)).json();
    link = (String(msg.HTML || msg.Text).match(/href="([^"]+)"/)?.[1] ?? String(msg.Text).match(/https?:\/\/\S+/)?.[0] ?? '').replace(/&amp;/g, '&');
    return link;
  }, { timeout: 30_000 }).not.toBe('');
  await page.goto(link).catch(() => undefined); // the callback redirects; the first navigation may be aborted
  await expect.poll(() => new URL(page.url()).pathname, { timeout: 15_000 }).not.toMatch(/^\/auth/);
  await page.waitForLoadState();
  if (page.url().includes('/login')) {
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
  }
  await expect(page.getByTestId('widget-today')).toBeVisible();
  await waitSynced(page);
  await expect(page.getByText(/Good (morning|afternoon|evening), Sara/)).toBeVisible();

  // sign out clears the session; protected pages redirect to login
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(/\/login/);
  await page.goto('/tasks');
  await page.waitForURL(/\/login\?next=%2Ftasks/);
});

test('wrong password is rejected', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('nobody@e2e.local');
  await page.getByLabel('Password').fill('Wrong1234');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByText('Invalid login credentials')).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});
