import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsNumber, IsObject, IsOptional, IsString, Length, Max, Min, ValidateIf } from 'class-validator';
import { DataSource, EntityManager } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { PageQuery, paged } from '../../common/pagination';
import { ScopeService } from '../../common/scope/scope.service';
import { AreaVersion } from '../../database/entities';
import { localDate, startOfLocalDayUtc, addDays } from '../../common/time';

class AreaDto {
  @ApiProperty() @IsString() @Length(1, 30) code: string;
  @ApiProperty() @IsString() @Length(2, 150) nameAr: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 30) areaType?: string;
  @ApiProperty({ enum: ['POLYGON', 'CIRCLE'] }) @IsIn(['POLYGON', 'CIRCLE']) boundaryType: 'POLYGON' | 'CIRCLE';
  @ApiPropertyOptional({ description: 'GeoJSON Polygon / MultiPolygon (lng, lat) when boundaryType = POLYGON' })
  @ValidateIf((o) => o.boundaryType === 'POLYGON') @IsObject() boundary?: { type: string; coordinates: unknown };
  @ApiPropertyOptional() @ValidateIf((o) => o.boundaryType === 'CIRCLE') @IsNumber() @Min(-90) @Max(90) centerLat?: number;
  @ApiPropertyOptional() @ValidateIf((o) => o.boundaryType === 'CIRCLE') @IsNumber() @Min(-180) @Max(180) centerLng?: number;
  @ApiPropertyOptional() @ValidateIf((o) => o.boundaryType === 'CIRCLE') @IsNumber() @Min(50) @Max(100000) radiusM?: number;
  @ApiPropertyOptional({ enum: ['ACTIVE', 'INACTIVE'] }) @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() changeReason?: string;
}
class UpdateAreaDto extends AreaDto {}
class AreaQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: string;
}

@Injectable()
export class AreasService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService) {}

  /** Normalises input to a valid MultiPolygon SQL expression ($n placeholders appended to params). */
  private boundarySql(dto: AreaDto, p: unknown[]): string {
    if (dto.boundaryType === 'CIRCLE') {
      if (dto.centerLat === undefined || dto.centerLng === undefined || !dto.radiusM) throw new AppException('VALIDATION_FAILED', { boundary: 'center + radius required' });
      p.push(dto.centerLng, dto.centerLat, dto.radiusM);
      return `ST_Multi(ST_Buffer(ST_SetSRID(ST_MakePoint($${p.length - 2}, $${p.length - 1}), 4326)::geography, $${p.length}, 'quad_segs=16')::geometry)`;
    }
    const g = dto.boundary;
    if (!g || !['Polygon', 'MultiPolygon'].includes(g.type)) throw new AppException('VALIDATION_FAILED', { boundary: 'GeoJSON Polygon or MultiPolygon required' });
    p.push(JSON.stringify(g));
    return `ST_Multi(ST_MakeValid(ST_SetSRID(ST_GeomFromGeoJSON($${p.length}), 4326)))`;
  }

  async list(q: AreaQuery, actor: AuthUser) {
    const p: unknown[] = [];
    const w = ['a.deleted_at IS NULL'];
    const ids = await this.scope.areaIds(actor);
    if (ids) { p.push(ids); w.push(`a.id = ANY($${p.length}::uuid[])`); }
    if (q.status) { p.push(q.status); w.push(`a.status = $${p.length}`); }
    if (q.search) { p.push(`%${q.search}%`); w.push(`(a.code ILIKE $${p.length} OR a.name_ar ILIKE $${p.length} OR a.name_en ILIKE $${p.length})`); }
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM areas a WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT a.id, a.code, a.name_ar AS "nameAr", a.name_en AS "nameEn", a.area_type AS "areaType", a.boundary_type AS "boundaryType",
              a.status, a.version, a.radius_m AS "radiusM", ST_AsGeoJSON(a.boundary, 6)::json AS boundary, ST_AsGeoJSON(a.center)::json AS center,
              round((ST_Area(a.boundary::geography) / 1e6)::numeric, 2) AS "areaKm2", a.created_at AS "createdAt", a.updated_at AS "updatedAt",
              (SELECT count(*)::int FROM branches b WHERE b.area_id = a.id AND b.deleted_at IS NULL) AS "branchCount",
              (SELECT count(*)::int FROM area_assignments x WHERE x.area_id = a.id AND x.effective_to IS NULL AND x.assignment_role = 'COORDINATOR') AS "coordinatorCount",
              (SELECT json_agg(json_build_object('assignmentId', x.id, 'userId', u.id, 'fullNameAr', u.full_name_ar, 'fullNameEn', u.full_name_en, 'role', x.assignment_role))
                 FROM area_assignments x JOIN users u ON u.id = x.user_id WHERE x.area_id = a.id AND x.effective_to IS NULL) AS assignees
         FROM areas a WHERE ${w.join(' AND ')} ORDER BY a.code LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async get(id: string, actor: AuthUser) {
    const ids = await this.scope.areaIds(actor);
    if (ids && !ids.includes(id)) throw new AppException('FORBIDDEN');
    const [a] = await this.ds.query(`SELECT id FROM areas WHERE id = $1 AND deleted_at IS NULL`, [id]);
    if (!a) throw new AppException('NOT_FOUND');
    const [area] = await this.ds.query(
      `SELECT a.id, a.code, a.name_ar AS "nameAr", a.name_en AS "nameEn", a.area_type AS "areaType", a.boundary_type AS "boundaryType", a.status, a.version,
              a.radius_m AS "radiusM", ST_AsGeoJSON(a.boundary, 6)::json AS boundary, ST_AsGeoJSON(a.center)::json AS center,
              round((ST_Area(a.boundary::geography) / 1e6)::numeric, 2) AS "areaKm2", a.created_at AS "createdAt"
         FROM areas a WHERE a.id = $1`, [id]);
    const assignments = await this.ds.query(
      `SELECT x.id, x.user_id AS "userId", u.full_name_ar AS "fullNameAr", u.full_name_en AS "fullNameEn", u.employee_id AS "employeeId", x.assignment_role AS role,
              x.effective_from AS "effectiveFrom", x.effective_to AS "effectiveTo"
         FROM area_assignments x JOIN users u ON u.id = x.user_id WHERE x.area_id = $1 ORDER BY x.effective_to NULLS FIRST, x.effective_from DESC`, [id]);
    const branches = await this.ds.query(`SELECT id, code, name_ar AS "nameAr", name_en AS "nameEn", status, ST_Y(location) AS lat, ST_X(location) AS lng, geofence_radius_m AS "geofenceRadiusM" FROM branches WHERE area_id = $1 AND deleted_at IS NULL ORDER BY code`, [id]);
    const versions = await this.ds.query(`SELECT v.version, v.change_reason AS "changeReason", v.created_at AS "createdAt", u.full_name_ar AS "changedBy" FROM area_versions v LEFT JOIN users u ON u.id = v.changed_by WHERE v.area_id = $1 ORDER BY v.version DESC`, [id]);
    return { ...area, assignments, branches, versions, performance: await this.performance(id) };
  }

  /** Area performance for the last 30 days (planned vs completed visits, checks, OOS rate, violations). */
  async performance(id: string) {
    const from = startOfLocalDayUtc(addDays(localDate(), -29));
    const [r] = await this.ds.query(
      `SELECT
         (SELECT count(*)::int FROM scheduled_visits sv JOIN branches b ON b.id = sv.branch_id WHERE b.area_id = $1 AND sv.scheduled_date >= $2::date AND sv.status NOT IN ('CANCELLED','RESCHEDULED')) AS "plannedVisits",
         (SELECT count(*)::int FROM scheduled_visits sv JOIN branches b ON b.id = sv.branch_id WHERE b.area_id = $1 AND sv.scheduled_date >= $2::date AND sv.status = 'COMPLETED') AS "completedVisits",
         (SELECT count(*)::int FROM scheduled_visits sv JOIN branches b ON b.id = sv.branch_id WHERE b.area_id = $1 AND sv.scheduled_date >= $2::date AND sv.status = 'MISSED') AS "missedVisits",
         (SELECT count(*)::int FROM stock_transactions s JOIN branches b ON b.id = s.branch_id WHERE b.area_id = $1 AND s.event_at >= $3 AND s.status = 'ACCEPTED') AS "stockRecords",
         (SELECT count(*)::int FROM oos_records o JOIN branches b ON b.id = o.branch_id WHERE b.area_id = $1 AND o.event_at >= $3 AND o.status = 'ACCEPTED') AS "oosRecords",
         (SELECT count(*)::int FROM location_logs l JOIN area_assignments x ON x.user_id = l.user_id AND x.area_id = $1 AND x.effective_to IS NULL WHERE l.recorded_at >= $3 AND l.inside_area = false) AS "outsideAreaFixes"`,
      [id, localDate(from), from]);
    const total = r.stockRecords + r.oosRecords;
    return { ...r, periodDays: 30, completionRate: r.plannedVisits ? Math.round((r.completedVisits / r.plannedVisits) * 1000) / 10 : null, oosShare: total ? Math.round((r.oosRecords / total) * 1000) / 10 : null };
  }

  private async snapshot(em: EntityManager, id: string, actor: AuthUser, reason?: string) {
    const [a] = await em.query(`SELECT id, code, name_ar, name_en, area_type, boundary_type, status, version, radius_m, ST_AsGeoJSON(center) AS center FROM areas WHERE id = $1`, [id]);
    await em.query(`INSERT INTO area_versions (area_id, version, boundary, snapshot, changed_by, change_reason) SELECT id, version, boundary, $2::jsonb, $3, $4 FROM areas WHERE id = $1`,
      [id, JSON.stringify(a), actor.id, reason ?? null]);
    void AreaVersion;
  }

  async create(dto: AreaDto, actor: AuthUser) {
    return this.ds.transaction(async (em) => {
      const p: unknown[] = [dto.code, dto.nameAr, dto.nameEn ?? null, dto.areaType ?? 'ZONE', dto.boundaryType, dto.status ?? 'ACTIVE', actor.id];
      const b = this.boundarySql(dto, p);
      const center = dto.boundaryType === 'CIRCLE' ? `ST_SetSRID(ST_MakePoint(${Number(dto.centerLng)}, ${Number(dto.centerLat)}), 4326)` : `ST_Centroid(${b})`;
      const radius = dto.boundaryType === 'CIRCLE' ? Number(dto.radiusM) : null;
      const [row] = await em.query(
        `INSERT INTO areas (code, name_ar, name_en, area_type, boundary_type, status, created_by, boundary, center, radius_m)
         VALUES ($1, $2, $3, $4, $5, $6, $7, ${b}, ${center}, ${radius === null ? 'NULL' : radius}) RETURNING id`, p);
      const [valid] = await em.query(`SELECT ST_IsValid(boundary) AS ok, ST_Area(boundary::geography) AS m2 FROM areas WHERE id = $1`, [row.id]);
      if (!valid.ok || valid.m2 < 1000) throw new AppException('VALIDATION_FAILED', { boundary: 'boundary must be a valid polygon of at least 1000 m²' });
      await this.snapshot(em, row.id, actor, 'created');
      await this.audit.log({ actor, action: 'AREA_CREATED', entityType: 'area', entityId: row.id, newState: { ...dto, boundary: dto.boundary ? '[geojson]' : undefined } }, em);
      return { id: row.id };
    });
  }

  async update(id: string, dto: UpdateAreaDto, actor: AuthUser) {
    return this.ds.transaction(async (em) => {
      const [before] = await em.query(`SELECT code, name_ar, name_en, status, version, ST_AsGeoJSON(boundary) AS boundary FROM areas WHERE id = $1 AND deleted_at IS NULL`, [id]);
      if (!before) throw new AppException('NOT_FOUND');
      const p: unknown[] = [id, dto.code, dto.nameAr, dto.nameEn ?? null, dto.areaType ?? 'ZONE', dto.boundaryType, dto.status ?? 'ACTIVE'];
      const b = this.boundarySql(dto, p);
      const center = dto.boundaryType === 'CIRCLE' ? `ST_SetSRID(ST_MakePoint(${Number(dto.centerLng)}, ${Number(dto.centerLat)}), 4326)` : `ST_Centroid(${b})`;
      const radius = dto.boundaryType === 'CIRCLE' ? Number(dto.radiusM) : null;
      await em.query(`UPDATE areas SET code = $2, name_ar = $3, name_en = $4, area_type = $5, boundary_type = $6, status = $7, boundary = ${b}, center = ${center},
                      radius_m = ${radius === null ? 'NULL' : radius}, version = version + 1, updated_at = now() WHERE id = $1`, p);
      await this.snapshot(em, id, actor, dto.changeReason ?? 'updated');
      await this.audit.log({ actor, action: 'AREA_UPDATED', entityType: 'area', entityId: id, previousState: { ...before, boundary: '[geojson v' + before.version + ']' }, newState: { ...dto, boundary: '[geojson]' }, reason: dto.changeReason }, em);
      return { id };
    });
  }

  async remove(id: string, actor: AuthUser) {
    const active = await this.ds.query(`SELECT 1 FROM area_assignments WHERE area_id = $1 AND effective_to IS NULL LIMIT 1`, [id]);
    if (active.length) throw new AppException('CONFLICT', { reason: 'area has active assignments' });
    await this.ds.query(`UPDATE areas SET deleted_at = now(), status = 'INACTIVE' WHERE id = $1`, [id]);
    await this.audit.log({ actor, action: 'AREA_DELETED', entityType: 'area', entityId: id });
    return { id };
  }
}

@ApiTags('areas') @ApiBearerAuth()
@Controller('areas')
export class AreasController {
  constructor(private areas: AreasService) {}
  @Get() @RequirePermissions('areas.view') list(@Query() q: AreaQuery, @CurrentUser() u: AuthUser) { return this.areas.list(q, u); }
  @Get(':id') @RequirePermissions('areas.view') get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.areas.get(id, u); }
  @Post() @RequirePermissions('areas.manage') create(@Body() dto: AreaDto, @CurrentUser() u: AuthUser) { return this.areas.create(dto, u); }
  @Patch(':id') @RequirePermissions('areas.manage') update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAreaDto, @CurrentUser() u: AuthUser) { return this.areas.update(id, dto, u); }
  @Delete(':id') @RequirePermissions('areas.manage') remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.areas.remove(id, u); }
}

@Module({ controllers: [AreasController], providers: [AreasService], exports: [AreasService] })
export class AreasModule {}
