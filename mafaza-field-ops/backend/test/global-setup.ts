import { ChildProcess, execSync, spawn } from 'child_process';
import * as path from 'path';
import { Client } from 'pg';
import { TEST_ENV } from './env';

/**
 * Black-box e2e setup: re-creates the test database, runs all migrations + seeds, then starts the real API
 * server (same entrypoint as production) on a dedicated port. Tests talk to it over HTTP and to PostgreSQL directly.
 */
export default async function globalSetup() {
  const url = new URL(TEST_ENV.DATABASE_URL);
  const dbName = url.pathname.slice(1);
  if (!/test/.test(dbName)) throw new Error(`Refusing to reset non-test database "${dbName}"`);
  const adminUrl = new URL(url.toString());
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  await admin.query(`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()`, [dbName]);
  await admin.query(`DROP DATABASE IF EXISTS "${dbName}"`);
  await admin.query(`CREATE DATABASE "${dbName}"`);
  await admin.end();

  const cwd = path.resolve(__dirname, '..');
  const env = { ...process.env, ...TEST_ENV };
  execSync('npm run -s migration:run', { cwd, env, stdio: 'pipe' });
  execSync('npm run -s seed', { cwd, env, stdio: 'pipe' });

  const server: ChildProcess = spawn(process.execPath, [require.resolve('ts-node/dist/bin'), '-r', 'tsconfig-paths/register', '--transpile-only', 'src/main.ts'], { cwd, env, stdio: ['ignore', 'ignore', 'pipe'], detached: true });
  let stderr = '';
  server.stderr?.on('data', (d) => { stderr = (stderr + d.toString()).slice(-4000); });
  server.unref();
  (server.stderr as any)?.unref?.();
  (globalThis as any).__MFO_SERVER__ = server;
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) throw new Error(`API server exited: ${stderr.slice(-2000)}`);
    try { if ((await fetch(`${TEST_ENV.API_URL}/health/live`)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 500));
  }
  server.kill('SIGTERM');
  throw new Error(`API server did not start: ${stderr.slice(-2000)}`);
}
