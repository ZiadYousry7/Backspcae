import { Controller, Get, Inject, Module } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import Redis from 'ioredis';
import { Public } from '../../common/auth/decorators';
import { APP_CONFIG, AppConfig } from '../../config/configuration';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(private ds: DataSource, @Inject(APP_CONFIG) private cfg: AppConfig) {}

  /** Liveness */
  @Public() @Get('live') live() { return { status: 'ok', time: new Date().toISOString() }; }

  /** Readiness: database (with PostGIS) and Redis. */
  @Public() @Get()
  async ready() {
    const checks: Record<string, string> = {};
    try { const [r] = await this.ds.query(`SELECT postgis_version() AS v`); checks.database = 'up'; checks.postgis = r.v.split(' ')[0]; } catch { checks.database = 'down'; }
    if (this.cfg.redisUrl) {
      const r = new Redis(this.cfg.redisUrl, { lazyConnect: true, connectTimeout: 1500, maxRetriesPerRequest: 0 });
      try { await r.connect(); checks.redis = (await r.ping()) === 'PONG' ? 'up' : 'down'; } catch { checks.redis = 'down'; } finally { r.disconnect(); }
    }
    const [m] = await this.ds.query(`SELECT max(name) AS last FROM migrations`).catch(() => [{ last: null }]);
    return { status: checks.database === 'up' ? 'ok' : 'degraded', checks, migration: m.last, version: process.env.npm_package_version ?? '1.0.0', time: new Date().toISOString() };
  }
}

@Module({ controllers: [HealthController] })
export class HealthModule {}
