export default async function globalTeardown() {
  const server = (globalThis as any).__MFO_SERVER__;
  if (!server?.pid) return;
  try { process.kill(-server.pid, 'SIGTERM'); } catch { /* already gone */ }
  await new Promise((r) => setTimeout(r, 800));
  try { process.kill(-server.pid, 'SIGKILL'); } catch { /* already gone */ }
}
