import { execSync } from 'node:child_process';
import { expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

let keys: { API_URL: string; SERVICE_ROLE_KEY: string; ANON_KEY: string } | null = null;
export function localKeys() {
  if (!keys) keys = JSON.parse(execSync('npx supabase status -o json', { cwd: `${__dirname}/../../..`, env: { ...process.env, DO_NOT_TRACK: '1' } }).toString());
  return keys!;
}
export const admin = () => createClient(localKeys().API_URL, localKeys().SERVICE_ROLE_KEY, { auth: { persistSession: false } });

export const PASSWORD = 'Str0ngPass!';
export const uniqueEmail = (tag: string) => `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e4)}@e2e.local`;

/** Creates a confirmed user (with their own organization unless skipOrg) through the Auth admin API. */
export async function createUser(tag: string, opts: { name?: string; orgName?: string; skipOrg?: boolean } = {}) {
  const email = uniqueEmail(tag);
  const { data, error } = await admin().auth.admin.createUser({ email, password: PASSWORD, email_confirm: true,
    user_metadata: { full_name: opts.name ?? `E2E ${tag}`, ...(opts.orgName ? { org_name: opts.orgName } : {}), ...(opts.skipOrg ? { skip_org: true } : {}) } });
  if (error) throw error;
  return { id: data.user!.id, email };
}

export async function login(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByTestId('sync-status')).toBeVisible();
  await waitSynced(page);
}

export async function waitSynced(page: Page) {
  await expect(page.getByTestId('sync-status')).toHaveAttribute('data-state', /synced|online/, { timeout: 30_000 });
}
