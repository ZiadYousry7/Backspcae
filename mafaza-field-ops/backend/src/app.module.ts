import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggerModule } from 'nestjs-pino';
import { buildDataSourceOptions } from './database/data-source';
import { loadConfig } from './config/configuration';
import { CommonModule } from './common/common.module';
import { AuthGuard } from './common/auth/auth.guard';
import { ResponseInterceptor } from './common/http/response.interceptor';
import { AllExceptionsFilter } from './common/http/exception.filter';
import { FieldCoreModule } from './modules/field-core/field-core.module';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { RolesModule } from './modules/roles/roles.module';
import { DevicesModule } from './modules/devices/devices.module';
import { AreasModule } from './modules/areas/areas.module';
import { BranchesModule } from './modules/branches/branches.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { SchedulesModule } from './modules/schedules/schedules.module';
import { SystemModule } from './modules/system/system.module';
import { HealthModule } from './modules/health/health.module';
import { FieldModules } from './modules/field.modules';

const cfg = loadConfig();

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? 'info',
        redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body.password', 'req.body.refreshToken'],
        autoLogging: { ignore: (req) => (req.url ?? '').includes('/health') },
        transport: cfg.env === 'development' && process.env.LOG_PRETTY !== 'false' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
        quietReqLogger: true,
      },
    }),
    TypeOrmModule.forRoot({ ...buildDataSourceOptions(cfg.databaseUrl) }),
    JwtModule.register({ global: true, secret: cfg.jwt.accessSecret, signOptions: { issuer: 'mafaza-field-ops' }, verifyOptions: { issuer: 'mafaza-field-ops' } }),
    ThrottlerModule.forRoot({ throttlers: [{ name: 'default', ttl: 60_000, limit: 300 }] }),
    ScheduleModule.forRoot(),
    CommonModule, FieldCoreModule, AuthModule, UsersModule, RolesModule, DevicesModule, AreasModule, BranchesModule, CatalogModule,
    SchedulesModule, SystemModule, HealthModule, ...FieldModules,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule {}
