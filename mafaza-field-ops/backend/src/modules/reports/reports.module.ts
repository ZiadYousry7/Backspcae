import { Controller, Get, Module, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AppException } from '../../common/errors';
import { ReportQueryDto } from '../field/management.dto';
import { toCsv, toPdf, toXlsx } from './export';
import { ReportFilters, ReportsService } from './reports.service';

const KINDS = ['daily', 'coordinators', 'branches', 'products'] as const;

@ApiTags('reports') @ApiBearerAuth()
@Controller()
export class ReportsController {
  constructor(private reports: ReportsService, private audit: AuditService) {}

  @Get('dashboard') @RequirePermissions('reports.view')
  dashboard(@CurrentUser() u: AuthUser, @Query('date') date?: string) { return this.reports.dashboard(u, date); }

  private run(kind: string, f: ReportFilters, u: AuthUser) {
    switch (kind) {
      case 'daily': return this.reports.daily(f, u);
      case 'coordinators': return this.reports.coordinatorPerformance(f, u);
      case 'branches': return this.reports.branchPerformance(f, u);
      case 'products': return this.reports.productAvailability(f, u);
      default: throw new AppException('NOT_FOUND');
    }
  }

  @Get('reports/:kind') @RequirePermissions('reports.view')
  @ApiQuery({ name: 'format', required: false, enum: ['json', 'xlsx', 'csv', 'pdf'] })
  async report(@Param('kind') kind: string, @Query() q: ReportQueryDto, @CurrentUser() u: AuthUser, @Res({ passthrough: true }) res: Response) {
    if (!KINDS.includes(kind as any)) throw new AppException('NOT_FOUND');
    const { format = 'json', ...filters } = q;
    const data = await this.run(kind, filters, u);
    if (format === 'json') return data;
    if (!u.permissions.has('reports.export')) throw new AppException('FORBIDDEN', { missing: ['reports.export'] });
    const spec = this.reports.spec(kind, data);
    const name = `mafaza-${kind}-${data.from}_${data.to}`;
    let buf: Buffer;
    if (format === 'xlsx') { buf = await toXlsx(spec); res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); }
    else if (format === 'csv') { buf = toCsv(spec); res.setHeader('Content-Type', 'text/csv; charset=utf-8'); }
    else if (format === 'pdf') { buf = await toPdf(spec); res.setHeader('Content-Type', 'application/pdf'); }
    else throw new AppException('VALIDATION_FAILED', { format: 'json|xlsx|csv|pdf' });
    res.setHeader('Content-Disposition', `attachment; filename="${name}.${format}"`);
    await this.audit.log({ actor: u, action: 'REPORT_EXPORTED', entityType: 'report', entityId: kind, newState: { format, filters, rows: spec.rows.length } });
    res.end(buf);
    return undefined;
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService], exports: [ReportsService] })
export class ReportsModule {}
