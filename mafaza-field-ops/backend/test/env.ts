/** Test environment: isolated database and port, no queues/background jobs, relaxed login rate limit. Test-only values. */
const PORT = process.env.TEST_PORT ?? '4100';
export const TEST_ENV = {
  NODE_ENV: 'test',
  PORT,
  API_URL: `http://127.0.0.1:${PORT}/api/v1`,
  DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/mafaza_test',
  DISABLE_QUEUES: 'true',
  DISABLE_JOBS: 'true',
  LOGIN_RATE_LIMIT: '1000',
  LOG_LEVEL: 'error',
  LOG_PRETTY: 'false',
  STORAGE_DRIVER: 'local',
  STORAGE_LOCAL_PATH: process.env.TEST_STORAGE_PATH ?? '/tmp/mafaza-test-storage',
  CLAMAV_HOST: '',
};
Object.assign(process.env, TEST_ENV);
