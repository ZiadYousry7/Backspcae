import { Module } from '@nestjs/common';
import { AttachmentsService } from './attachments.service';
import { AttachmentsWebController, FieldController, TrackingController } from './field.controller';
import { FieldOpsService } from './field-ops.service';
import { InventoryService } from './inventory.service';
import { AlertsController, InventoryController, VisitsController } from './management.controller';
import { MobileService } from './mobile.service';
import { SessionsService } from './sessions.service';
import { SyncService } from './sync.service';
import { TrackingService } from './tracking.service';
import { VisitPlansService } from './visit-plans.service';

@Module({
  controllers: [FieldController, AttachmentsWebController, TrackingController, InventoryController, VisitsController, AlertsController],
  providers: [FieldOpsService, SessionsService, AttachmentsService, SyncService, TrackingService, MobileService, InventoryService, VisitPlansService],
  exports: [FieldOpsService, SessionsService, SyncService, TrackingService, InventoryService, VisitPlansService],
})
export class FieldModule {}
