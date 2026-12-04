export interface AppConfig {
  env: string;
  port: number;
  apiPrefix: string;
  timezone: string;
  corsOrigins: string[];
  databaseUrl: string;
  redisUrl: string | null;
  jwt: { accessSecret: string; accessTtl: number; refreshTtlDays: number; offlineSecret: string };
  dataEncryptionKey: Buffer;
  storage: {
    driver: 'local' | 's3'; localPath: string; endpoint?: string; region: string; bucket: string;
    accessKeyId?: string; secretAccessKey?: string; forcePathStyle: boolean; maxBytes: number;
  };
  integrity: { playPackage?: string; playServiceAccount?: string; appleTeamId?: string; appleBundleId?: string };
  fcm: { projectId?: string; serviceAccountJson?: string };
  clamav: { host?: string; port: number };
  swaggerEnabled: boolean;
}

function required(name: string, fallbackForDev?: string): string {
  const v = process.env[name];
  if (v && v.length > 0) return v;
  if (process.env.NODE_ENV === 'production' || fallbackForDev === undefined) {
    throw new Error(`Missing required environment variable ${name}`);
  }
  return fallbackForDev;
}

export function loadConfig(): AppConfig {
  const accessSecret = required('JWT_ACCESS_SECRET', 'dev-access-secret-please-change-0123456789');
  const offlineSecret = required('OFFLINE_TOKEN_SECRET', 'dev-offline-secret-please-change-012345678');
  if (process.env.NODE_ENV === 'production' && (accessSecret.length < 32 || offlineSecret.length < 32)) {
    throw new Error('JWT secrets must be at least 32 characters in production');
  }
  const key = Buffer.from(required('DATA_ENCRYPTION_KEY', 'ZGV2LW9ubHktZGF0YS1lbmNyeXB0aW9uLWtleS0zMmI='), 'base64');
  if (key.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must be 32 bytes base64-encoded');
  return {
    env: process.env.NODE_ENV ?? 'development',
    port: parseInt(process.env.PORT ?? '4000', 10),
    apiPrefix: process.env.API_PREFIX ?? 'api/v1',
    timezone: process.env.APP_TIMEZONE ?? 'Africa/Cairo',
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',').map((s) => s.trim()).filter(Boolean),
    databaseUrl: required('DATABASE_URL', 'postgres://postgres:postgres@localhost:5432/mafaza'),
    redisUrl: process.env.REDIS_URL || null,
    jwt: {
      accessSecret,
      accessTtl: parseInt(process.env.JWT_ACCESS_TTL ?? '900', 10),
      refreshTtlDays: parseInt(process.env.JWT_REFRESH_TTL_DAYS ?? '14', 10),
      offlineSecret,
    },
    dataEncryptionKey: key,
    storage: {
      driver: (process.env.STORAGE_DRIVER as 'local' | 's3') ?? 'local',
      localPath: process.env.STORAGE_LOCAL_PATH ?? './storage',
      endpoint: process.env.S3_ENDPOINT || undefined,
      region: process.env.S3_REGION ?? 'eu-central-1',
      bucket: process.env.S3_BUCKET ?? 'mafaza-field-ops',
      accessKeyId: process.env.S3_ACCESS_KEY_ID || undefined,
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || undefined,
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
      maxBytes: parseInt(process.env.UPLOAD_MAX_BYTES ?? '10485760', 10),
    },
    integrity: {
      playPackage: process.env.PLAY_INTEGRITY_PACKAGE_NAME || undefined,
      playServiceAccount: process.env.PLAY_INTEGRITY_SERVICE_ACCOUNT_JSON || undefined,
      appleTeamId: process.env.APPLE_APP_ATTEST_TEAM_ID || undefined,
      appleBundleId: process.env.APPLE_APP_ATTEST_BUNDLE_ID || undefined,
    },
    fcm: { projectId: process.env.FCM_PROJECT_ID || undefined, serviceAccountJson: process.env.FCM_SERVICE_ACCOUNT_JSON || undefined },
    clamav: { host: process.env.CLAMAV_HOST || undefined, port: parseInt(process.env.CLAMAV_PORT ?? '3310', 10) },
    swaggerEnabled: process.env.SWAGGER_ENABLED !== 'false',
  };
}

export const APP_CONFIG = Symbol('APP_CONFIG');
