import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { loadConfig } from './config/configuration';

/** Shared app configuration (used by main.ts and e2e tests). */
export function configureApp(app: INestApplication, opts: { logger?: boolean } = {}) {
  const cfg = loadConfig();
  if (opts.logger !== false) app.useLogger(app.get(Logger));
  const http = app.getHttpAdapter().getInstance();
  http.set('trust proxy', 1);
  http.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.enableCors({ origin: cfg.corsOrigins, credentials: false, allowedHeaders: ['Authorization', 'Content-Type', 'X-Device-Id', 'Idempotency-Key'], maxAge: 600 });
  app.setGlobalPrefix(cfg.apiPrefix);
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, transformOptions: { enableImplicitConversion: false } }));
  if (cfg.swaggerEnabled) {
    const doc = SwaggerModule.createDocument(app, new DocumentBuilder()
      .setTitle('Mafaza Field Operations API').setVersion('1.0')
      .setDescription('REST API for the coordinator mobile app and management portal. All timestamps are UTC (ISO-8601); business rules use Africa/Cairo.')
      .addBearerAuth().build());
    SwaggerModule.setup('api/docs', app, doc, { jsonDocumentUrl: 'api/docs-json' });
  }
  return cfg;
}
