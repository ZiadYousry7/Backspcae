import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const cfg = configureApp(app);
  app.enableShutdownHooks();
  await app.listen(cfg.port, '0.0.0.0');
}
void bootstrap();
