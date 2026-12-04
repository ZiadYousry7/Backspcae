import 'reflect-metadata';
import { DataSource, DataSourceOptions } from 'typeorm';
import { ALL_ENTITIES } from './entities';
import { SnakeNamingStrategy } from './naming.strategy';
import * as fs from 'fs';
import * as path from 'path';
import { types as pgTypes } from 'pg';

// Return SQL DATE columns as 'YYYY-MM-DD' strings (calendar dates have no timezone; a JS Date would shift them).
pgTypes.setTypeParser(1082, (v: string) => v);

// Minimal .env loader for CLI usage (migrations / seed) without extra deps.
const envFile = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

/**
 * TLS to PostgreSQL. Certificates are VERIFIED by default; provide the provider's CA with DATABASE_SSL_CA
 * (PEM text or a file path). Skipping verification needs an explicit DATABASE_SSL_INSECURE=true (not for production).
 */
function sslOptions(): false | import('tls').TlsOptions {
  if (process.env.DATABASE_SSL !== 'true') return false;
  const ca = process.env.DATABASE_SSL_CA;
  const caPem = ca ? (ca.includes('BEGIN CERTIFICATE') ? ca : fs.readFileSync(ca, 'utf8')) : undefined;
  const insecure = process.env.DATABASE_SSL_INSECURE === 'true';
  if (insecure && process.env.NODE_ENV === 'production') throw new Error('DATABASE_SSL_INSECURE is not allowed in production');
  return { rejectUnauthorized: !insecure, ...(caPem ? { ca: caPem } : {}) };
}

export function buildDataSourceOptions(url = process.env.DATABASE_URL): DataSourceOptions {
  return {
    type: 'postgres',
    url,
    ssl: sslOptions(),
    entities: ALL_ENTITIES,
    migrations: [path.join(__dirname, 'migrations', '*.{ts,js}')],
    namingStrategy: new SnakeNamingStrategy(),
    synchronize: false,
    migrationsRun: false,
    logging: ['error'],
    extra: { max: 20 },
  };
}

export default new DataSource(buildDataSourceOptions());
