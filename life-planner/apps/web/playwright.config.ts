import { defineConfig, devices } from '@playwright/test';

// E2E runs against the production build (`next build`) served on :3000 and the LOCAL Supabase stack.
// The service-role key is read at runtime from `supabase status` inside the test helpers only — never shipped to the app.
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3000', trace: 'off', screenshot: 'only-on-failure', launchOptions: { executablePath: process.env.PW_CHROMIUM ?? '/opt/pw-browsers/chromium' } },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } }, testIgnore: /mobile\.spec/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
  ],
  webServer: { command: 'npx next start -p 3000', url: 'http://localhost:3000/login', reuseExistingServer: true, timeout: 120_000, env: { NEXT_TELEMETRY_DISABLED: '1' } },
});
