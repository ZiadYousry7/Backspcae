import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, ReqMeta, RequestMeta, RequirePermissions } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { WorkSession, SessionStatus } from '../../database/entities';
import { AttachmentsService } from './attachments.service';
import { BranchClosedDto, CompleteVisitDto, EndSessionDto, OosDto, StartSessionDto, StartVisitDto, StockDto, SyncBatchDto, TrackBatchDto } from './field.dto';
import { FieldOpsService } from './field-ops.service';
import { FieldCtx } from './field.types';
import { MobileService } from './mobile.service';
import { SessionsService } from './sessions.service';
import { SyncService } from './sync.service';
import { TrackingService } from './tracking.service';

/** Coordinator (mobile) endpoints. Every call is re-validated server-side. */
@ApiTags('mobile') @ApiBearerAuth() @RequirePermissions('mobile.access')
@Controller()
export class FieldController {
  constructor(
    private ds: DataSource, private sessions: SessionsService, private ops: FieldOpsService, private sync: SyncService,
    private attachments: AttachmentsService, private tracking: TrackingService, private mobile: MobileService,
  ) {}

  @Get('mobile/bootstrap') bootstrap(@CurrentUser() u: AuthUser) { return this.mobile.bootstrap(u); }
  @Get('mobile/history') history(@CurrentUser() u: AuthUser, @Query('days') days?: string) { return this.mobile.history(u, days ? parseInt(days, 10) : 7); }
  @Get('mobile/summary') summary(@CurrentUser() u: AuthUser) { return this.mobile.summary(u); }

  @Post('sessions/start') start(@CurrentUser() u: AuthUser, @Body() d: StartSessionDto, @ReqMeta() m: RequestMeta) { return this.sessions.start(u, d.location, d.signals, m.ip); }
  @Get('sessions/current') current(@CurrentUser() u: AuthUser) { return this.sessions.current(u); }
  @Post('sessions/:id/offline-authorization') renew(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.sessions.renew(u, id); }
  @Post('sessions/:id/end') @HttpCode(200) end(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() d: EndSessionDto) { return this.sessions.end(u, id, d.location); }

  private async ctx(u: AuthUser, d: { clientEventId: string; location: any; signals?: any; eventAt?: string }, em: FieldCtx['em']): Promise<FieldCtx> {
    const s = await em.getRepository(WorkSession).findOne({ where: { userId: u.id, status: SessionStatus.ACTIVE } });
    if (!s) throw new AppException('SESSION_REQUIRED');
    const now = new Date();
    const eventAt = d.eventAt ? new Date(d.eventAt) : now;
    return { userId: u.id, username: u.username, deviceId: u.deviceId!, sessionId: s.id, clientEventId: d.clientEventId, eventAt, receivedAt: now,
      offline: false, location: { lat: d.location.lat, lng: d.location.lng, accuracyM: d.location.accuracyM, isMocked: d.location.isMocked }, signals: d.signals, em };
  }

  private async online(u: AuthUser, d: any, action: string, fn: (c: FieldCtx) => Promise<any>) {
    if (u.client !== 'MOBILE') throw new AppException('CLIENT_NOT_ALLOWED');
    const out = await this.ds.transaction(async (em) => {
      const c = await this.ctx(u, d, em);
      const o = await this.ops.run(c, () => fn(c));
      if (o.status !== 'REJECTED') await this.ops.auditOutcome(c, action, o);
      return o;
    });
    return FieldOpsService.toHttp(out);
  }

  @Post('visits/start') startVisit(@CurrentUser() u: AuthUser, @Body() d: StartVisitDto) { return this.online(u, d, 'VISIT_STARTED', (c) => this.ops.startVisit(c, d)); }
  @Post('visits/:id/complete') @HttpCode(200) completeVisit(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() d: CompleteVisitDto) { return this.online(u, d, 'VISIT_COMPLETED', (c) => this.ops.completeVisit(c, { visitId: id, notes: d.notes })); }
  @Post('visits/branch-closed') branchClosed(@CurrentUser() u: AuthUser, @Body() d: BranchClosedDto) { return this.online(u, d, 'BRANCH_CLOSED_REPORTED', (c) => this.ops.reportBranchClosed(c, d)); }
  @Post('stock') @RequirePermissions('mobile.access', 'stock.create') stock(@CurrentUser() u: AuthUser, @Body() d: StockDto) { return this.online(u, d, 'STOCK_SUBMITTED', (c) => this.ops.recordStock(c, d)); }
  @Post('oos') @RequirePermissions('mobile.access', 'oos.create') oos(@CurrentUser() u: AuthUser, @Body() d: OosDto) { return this.online(u, d, 'OOS_SUBMITTED', (c) => this.ops.recordOos(c, d)); }

  @Post('attachments') @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' }, clientAttachmentId: { type: 'string' }, sha256: { type: 'string' }, capturedAt: { type: 'string' }, captureSource: { type: 'string' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 12 * 1024 * 1024, files: 1 } }))
  upload(@CurrentUser() u: AuthUser, @UploadedFile() file: Express.Multer.File, @Body() b: Record<string, string>) {
    if (u.client !== 'MOBILE') throw new AppException('CLIENT_NOT_ALLOWED');
    return this.attachments.upload(u, file, { clientAttachmentId: b.clientAttachmentId, sha256: b.sha256, capturedAt: b.capturedAt, captureSource: b.captureSource });
  }

  @Post('sync/events') @HttpCode(200)
  syncEvents(@CurrentUser() u: AuthUser, @Body() d: SyncBatchDto) { return this.sync.process(u, d.authorizationId, d.events, { pendingCount: d.pendingCount }); }
  @Get('sync/status') syncStatus(@CurrentUser() u: AuthUser, @Query('ids') ids = '') { return this.sync.status(u, ids.split(',').filter(Boolean)); }

  @Post('tracking/locations') @HttpCode(200)
  track(@CurrentUser() u: AuthUser, @Body() d: TrackBatchDto) { return this.tracking.ingest(u, d.sessionId, d.points, { pendingSyncCount: d.pendingSyncCount, appState: d.appState }); }
}

/** Attachment content is readable from the web (oos.view) and by the uploader. */
@ApiTags('attachments') @ApiBearerAuth()
@Controller('attachments')
export class AttachmentsWebController {
  constructor(private attachments: AttachmentsService) {}
  @Get(':id/content') @RequirePermissions('oos.view')
  async content(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const c = await this.attachments.content(id, u);
    res.setHeader('Content-Type', c.mime);
    res.setHeader('X-Content-SHA256', c.sha256);
    res.setHeader('X-Integrity-Verified', String(c.intact));
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(c.buf);
  }
}

@ApiTags('tracking') @ApiBearerAuth()
@Controller('tracking')
export class TrackingController {
  constructor(private tracking: TrackingService) {}
  @Get('live') @RequirePermissions('tracking.view')
  live(@CurrentUser() u: AuthUser, @Query() q: { areaId?: string; supervisorId?: string; coordinatorId?: string; status?: string }) { return this.tracking.live(u, q); }
  @Get('history') @RequirePermissions('tracking.history')
  history(@CurrentUser() u: AuthUser, @Query('userId', ParseUUIDPipe) userId: string, @Query('from') from: string, @Query('to') to: string) { return this.tracking.history(u, userId, from, to); }
}
