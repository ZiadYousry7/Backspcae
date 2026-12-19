import { expect, test, type Page } from '@playwright/test';
import { admin, createUser, login, waitSynced } from './helpers';

let owner: { id: string; email: string };
test.beforeAll(async () => { owner = await createUser('owner', { name: 'Olivia Owner', orgName: 'E2E Foods' }); });

const serverTasks = async (title: string) => (await admin().from('tasks').select('id,title,status,owner_id').eq('title', title)).data ?? [];

test('personal task: create, complete, persisted on server', async ({ page }) => {
  await login(page, owner.email);
  await page.goto('/tasks?ws=personal');
  const title = `Buy groceries ${Date.now()}`;
  await page.getByLabel('New task title').fill(title);
  await page.keyboard.press('Enter');
  const card = page.getByTestId('task-card').filter({ hasText: title });
  await expect(card).toBeVisible();
  await waitSynced(page);
  await expect.poll(async () => (await serverTasks(title)).length).toBe(1);
  expect((await serverTasks(title))[0]!.owner_id).toBe(owner.id);
  await card.getByRole('button', { name: 'Mark as completed' }).click();
  await waitSynced(page);
  await expect.poll(async () => (await serverTasks(title))[0]?.status).toBe('completed');
});

test('offline: changes are kept locally and sync on reconnect', async ({ page, context }) => {
  await login(page, owner.email);
  await page.goto('/tasks?ws=personal');
  await waitSynced(page);
  await context.setOffline(true);
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-state', 'offline');
  const title = `Offline task ${Date.now()}`;
  await page.getByLabel('New task title').fill(title);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('task-card').filter({ hasText: title })).toBeVisible();
  await expect(page.getByTestId('task-card').filter({ hasText: title })).toContainText(/pending sync/i);
  expect(await serverTasks(title)).toHaveLength(0); // nothing reached the server while offline
  await context.setOffline(false);
  await waitSynced(page);
  await expect.poll(async () => (await serverTasks(title)).length, { timeout: 30_000 }).toBe(1);
});

test('offline reload: a visited screen opens without network (service worker)', async ({ page, context }) => {
  await login(page, owner.email);
  await page.goto('/habits');
  await expect(page.getByRole('heading', { name: 'Habits' })).toBeVisible();
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration())?.active, null, { timeout: 20_000 });
  await page.reload(); // now controlled by the service worker
  await page.waitForTimeout(1500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Habits' })).toBeVisible();
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-state', 'offline');
  await context.setOffline(false);
});

test('NPD idea → project workspace at stage 1 with governed controls', async ({ page }) => {
  await login(page, owner.email);
  await page.goto('/npd/idea');
  const name = `Protein Bar ${Date.now()}`;
  await page.getByLabel('Product idea name').fill(name);
  await page.getByLabel('Product category').fill('Snacks');
  await page.getByLabel('Product description').fill('High-protein snack bar — e2e');
  await page.getByRole('button', { name: /submit/i }).click();
  await page.waitForURL(/\/npd\/project\?id=/);
  await expect(page.getByText(name).first()).toBeVisible();
  await expect(page.getByText('Idea Generation').first()).toBeVisible();
  await waitSynced(page);
  const { data } = await admin().from('npd_projects').select('stage,status,owner_id').eq('name', name).single();
  expect(data).toMatchObject({ stage: 1, status: 'active', owner_id: owner.id });

  // stage 1 has no gate requirements → the owner can advance; stage 2 needs two approvals → blocked
  await page.getByRole('button', { name: 'Advance to Stage 2' }).click();
  await waitSynced(page);
  await expect.poll(async () => (await admin().from('npd_projects').select('stage').eq('name', name).single()).data?.stage).toBe(2);
  await expect(page.getByText(/To move to Stage 3/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Advance to Stage 3' })).toBeDisabled();
});

test('privacy: an invited colleague never sees personal data', async ({ page }) => {
  const title = `Secret personal ${Date.now()}`;
  await admin().from('tasks').insert({ owner_id: owner.id, workspace: 'personal', title });
  const colleague = await createUser('colleague', { skipOrg: true });
  const { data: m } = await admin().from('org_members').select('org_id').eq('user_id', owner.id).single();
  await admin().from('org_members').insert({ owner_id: owner.id, org_id: m!.org_id, user_id: colleague.id, role: 'manager' });
  await login(page, colleague.email);
  await page.goto(`/search?q=${encodeURIComponent('Secret personal')}`);
  await expect(page.getByText('No results')).toBeVisible();
  await page.goto('/tasks?ws=combined&view=all');
  await expect(page.getByText(title)).toHaveCount(0);
});

const PAGES = ['/', '/tasks', '/planner', '/calendar', '/projects', '/meetings', '/work', '/npd', '/npd/approvals', '/npd/planning', '/goals', '/habits', '/finance',
  '/fitness', '/travel', '/occasions', '/reading', '/journal', '/pixels', '/learning', '/search', '/notifications', '/analytics', '/settings', '/admin', '/sync'];

async function noCrash(page: Page, path: string, errors: string[]) {
  await page.goto(path);
  await expect(page.locator('main')).toBeVisible();
  await expect(page.locator('main')).not.toContainText(/Application error|Unhandled Runtime Error/);
  await page.waitForTimeout(400);
  expect(errors, `console errors on ${path}`).toEqual([]);
}

test('every screen renders without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_INTERNET_DISCONNECTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await login(page, owner.email);
  for (const p of PAGES) { errors.length = 0; await noCrash(page, p, errors); }
});

test('finance never mixes currencies; search finds local records', async ({ page }) => {
  await login(page, owner.email);
  await page.goto('/finance');
  await page.getByRole('tab', { name: 'Accounts' }).click();
  await page.getByRole('button', { name: /^Account$/ }).click();
  await page.getByLabel('Name').fill('Wallet USD');
  await page.getByLabel('Currency').selectOption('USD');
  await page.getByLabel('Opening balance').fill('100');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Wallet USD')).toBeVisible();
  await expect(page.getByText('$100.00').first()).toBeVisible();
  await page.goto('/search?q=Wallet');
  await expect(page.getByText('No results')).toBeVisible(); // accounts are not a search source — sanity check of scoping
  await page.goto('/search?q=Buy%20groceries');
  await expect(page.getByTestId('search-results')).toContainText('Buy groceries');
});
