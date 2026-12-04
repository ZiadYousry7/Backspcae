import { Global, Module } from '@nestjs/common';
import { APP_CONFIG, loadConfig } from '../config/configuration';
import { AuditService } from './audit/audit.service';
import { SettingsService } from './settings/settings.service';
import { ScopeService } from './scope/scope.service';
import { AlertsService } from './alerts/alerts.service';
import { PushService } from './alerts/push.service';
import { StorageService } from './storage/storage.service';
import { IntegrityService } from './integrity/integrity.service';

@Global()
@Module({
  providers: [{ provide: APP_CONFIG, useFactory: loadConfig }, AuditService, SettingsService, ScopeService, AlertsService, PushService, StorageService, IntegrityService],
  exports: [APP_CONFIG, AuditService, SettingsService, ScopeService, AlertsService, PushService, StorageService, IntegrityService],
})
export class CommonModule {}
