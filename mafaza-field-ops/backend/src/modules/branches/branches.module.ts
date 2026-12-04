import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Put, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, Min } from 'class-validator';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { PageQuery, paged, sortClause } from '../../common/pagination';
import { ScopeService } from '../../common/scope/scope.service';
import { buildTemplate, ImportResult, readSheet } from '../../common/excel';
import { BranchAssortment } from '../../database/entities';

class BranchDto {
  @ApiProperty() @IsString() @Length(1, 30) code: string;
  @ApiProperty() @IsString() @Length(2, 150) nameAr: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() chain?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() address?: string;
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) lat: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) lng: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(10) @Max(5000) geofenceRadiusM?: number;
  @ApiProperty() @IsUUID() areaId: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: string;
  @ApiPropertyOptional({ description: '{ minDurationMinutes, frequencyPerWeek, notes }' }) @IsOptional() @IsObject() visitRequirements?: Record<string, unknown>;
}
class BranchQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: string;
}
class AssortmentDto { @ApiProperty({ type: [String] }) @IsArray() @IsUUID('all', { each: true }) skuIds: string[]; }
class ImportQuery { @ApiPropertyOptional() @IsOptional() @Type(() => String) @IsIn(['true', 'false']) dryRun?: string; }

const COLS = [
  { key: 'code', header: 'code', example: 'BR-0101', note: 'Unique branch code (required)' },
  { key: 'nameAr', header: 'nameAr', example: 'كارفور المعادي', width: 28, note: 'Arabic name (required)' },
  { key: 'nameEn', header: 'nameEn', example: 'Carrefour Maadi', width: 28 },
  { key: 'chain', header: 'chain', example: 'Carrefour' },
  { key: 'address', header: 'address', example: 'Road 9, Maadi, Cairo', width: 35 },
  { key: 'lat', header: 'lat', example: 29.9602, note: 'Latitude WGS84 (required)' },
  { key: 'lng', header: 'lng', example: 31.2569, note: 'Longitude WGS84 (required)' },
  { key: 'geofenceRadiusM', header: 'geofenceRadiusM', example: 150, note: '10-5000 meters, default 150' },
  { key: 'areaCode', header: 'areaCode', example: 'CAI-S', note: 'Existing area code (required)' },
  { key: 'status', header: 'status', example: 'ACTIVE', note: 'ACTIVE / INACTIVE' },
  { key: 'minDurationMinutes', header: 'minDurationMinutes', example: 20 },
];

@Injectable()
export class BranchesService {
  constructor(private ds: DataSource, private audit: AuditService, private scope: ScopeService) {}

  async list(q: BranchQuery, actor: AuthUser) {
    const p: unknown[] = [];
    const w = ['b.deleted_at IS NULL'];
    const ids = await this.scope.areaIds(actor);
    if (ids) { p.push(ids); w.push(`b.area_id = ANY($${p.length}::uuid[])`); }
    if (q.areaId) { p.push(q.areaId); w.push(`b.area_id = $${p.length}`); }
    if (q.status) { p.push(q.status); w.push(`b.status = $${p.length}`); }
    if (q.search) { p.push(`%${q.search}%`); w.push(`(b.code ILIKE $${p.length} OR b.name_ar ILIKE $${p.length} OR b.name_en ILIKE $${p.length} OR b.chain ILIKE $${p.length})`); }
    const [col, dir] = sortClause(q, { code: 'b.code', name: 'b.name_ar', area: 'a.code', createdAt: 'b.created_at' }, 'b.code');
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM branches b WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT b.id, b.code, b.name_ar AS "nameAr", b.name_en AS "nameEn", b.chain, b.address, ST_Y(b.location) AS lat, ST_X(b.location) AS lng,
              b.geofence_radius_m AS "geofenceRadiusM", b.area_id AS "areaId", a.code AS "areaCode", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn",
              b.status, b.visit_requirements AS "visitRequirements", b.created_at AS "createdAt",
              ST_Covers(a.boundary, b.location) AS "insideArea",
              (SELECT max(v.started_at) FROM visits v WHERE v.branch_id = b.id) AS "lastVisitAt",
              (SELECT count(*)::int FROM branch_assortments ba WHERE ba.branch_id = b.id) AS "assortmentSize"
         FROM branches b JOIN areas a ON a.id = b.area_id WHERE ${w.join(' AND ')} ORDER BY ${col} ${dir} LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async get(id: string, actor: AuthUser) {
    const [b] = await this.ds.query(
      `SELECT b.id, b.code, b.name_ar AS "nameAr", b.name_en AS "nameEn", b.chain, b.address, ST_Y(b.location) AS lat, ST_X(b.location) AS lng,
              b.geofence_radius_m AS "geofenceRadiusM", b.area_id AS "areaId", a.name_ar AS "areaNameAr", a.name_en AS "areaNameEn", b.status, b.visit_requirements AS "visitRequirements"
         FROM branches b JOIN areas a ON a.id = b.area_id WHERE b.id = $1 AND b.deleted_at IS NULL`, [id]);
    const scoped = await this.scope.areaIds(actor);
    if (b && scoped && !scoped.includes(b.areaId)) throw new AppException('FORBIDDEN');
    if (!b) throw new AppException('NOT_FOUND');
    const assortment = await this.ds.query(`SELECT s.id, s.sku_code AS "skuCode", p.name_ar AS "nameAr", p.name_en AS "nameEn" FROM branch_assortments ba JOIN skus s ON s.id = ba.sku_id JOIN products p ON p.id = s.product_id WHERE ba.branch_id = $1 ORDER BY s.sku_code`, [id]);
    return { ...b, assortment };
  }

  private async validateInsideArea(areaId: string, lat: number, lng: number) {
    const [r] = await this.ds.query(`SELECT ST_Covers(boundary, ST_SetSRID(ST_MakePoint($2,$3),4326)) AS inside FROM areas WHERE id = $1 AND deleted_at IS NULL`, [areaId, lng, lat]);
    if (!r) throw new AppException('VALIDATION_FAILED', { areaId: 'area not found' });
    return r.inside as boolean;
  }

  async create(dto: BranchDto, actor: AuthUser) {
    const inside = await this.validateInsideArea(dto.areaId, dto.lat, dto.lng);
    if (!inside) throw new AppException('VALIDATION_FAILED', { location: 'branch location must be inside its area boundary' });
    const [row] = await this.ds.query(
      `INSERT INTO branches (code, name_ar, name_en, chain, address, location, geofence_radius_m, area_id, status, visit_requirements, created_by)
       VALUES ($1,$2,$3,$4,$5, ST_SetSRID(ST_MakePoint($6,$7),4326), $8, $9, $10, $11, $12) RETURNING id`,
      [dto.code, dto.nameAr, dto.nameEn ?? null, dto.chain ?? null, dto.address ?? null, dto.lng, dto.lat, dto.geofenceRadiusM ?? 150, dto.areaId, dto.status ?? 'ACTIVE', JSON.stringify(dto.visitRequirements ?? {}), actor.id]);
    await this.audit.log({ actor, action: 'BRANCH_CREATED', entityType: 'branch', entityId: row.id, newState: dto });
    return { id: row.id };
  }

  async update(id: string, dto: BranchDto, actor: AuthUser) {
    const before = await this.get(id, actor);
    if (!(await this.validateInsideArea(dto.areaId, dto.lat, dto.lng))) throw new AppException('VALIDATION_FAILED', { location: 'branch location must be inside its area boundary' });
    await this.ds.query(
      `UPDATE branches SET code=$2, name_ar=$3, name_en=$4, chain=$5, address=$6, location=ST_SetSRID(ST_MakePoint($7,$8),4326), geofence_radius_m=$9, area_id=$10, status=$11, visit_requirements=$12, updated_at=now() WHERE id=$1`,
      [id, dto.code, dto.nameAr, dto.nameEn ?? null, dto.chain ?? null, dto.address ?? null, dto.lng, dto.lat, dto.geofenceRadiusM ?? 150, dto.areaId, dto.status ?? 'ACTIVE', JSON.stringify(dto.visitRequirements ?? {})]);
    await this.audit.log({ actor, action: 'BRANCH_UPDATED', entityType: 'branch', entityId: id, previousState: { ...before, assortment: undefined }, newState: dto });
    return { id };
  }

  async remove(id: string, actor: AuthUser) {
    const pending = await this.ds.query(`SELECT 1 FROM scheduled_visits WHERE branch_id = $1 AND status = 'PLANNED' AND scheduled_date >= CURRENT_DATE LIMIT 1`, [id]);
    if (pending.length) throw new AppException('CONFLICT', { reason: 'branch has upcoming planned visits' });
    await this.ds.query(`UPDATE branches SET deleted_at = now(), status = 'INACTIVE' WHERE id = $1`, [id]);
    await this.audit.log({ actor, action: 'BRANCH_DELETED', entityType: 'branch', entityId: id });
    return { id };
  }

  async setAssortment(id: string, skuIds: string[], actor: AuthUser) {
    await this.ds.transaction(async (em) => {
      await em.getRepository(BranchAssortment).delete({ branchId: id });
      if (skuIds.length) await em.getRepository(BranchAssortment).insert([...new Set(skuIds)].map((skuId) => ({ branchId: id, skuId })));
      await this.audit.log({ actor, action: 'BRANCH_ASSORTMENT_SET', entityType: 'branch', entityId: id, newState: { count: skuIds.length } }, em);
    });
    return { id, count: skuIds.length };
  }

  template() {
    return buildTemplate('Branches', COLS, [
      'Mafaza Field Operations - Branch import template',
      'Fill one row per branch on the "Branches" sheet. Required: code, nameAr, lat, lng, areaCode.',
      'Existing codes are UPDATED, new codes are CREATED. Branch location must be inside the area boundary.',
      'Upload with dryRun=true first to validate without saving.',
    ]);
  }

  async import(buffer: Buffer, dryRun: boolean, actor: AuthUser): Promise<ImportResult> {
    const rows = await readSheet(buffer);
    const areas: { id: string; code: string }[] = await this.ds.query(`SELECT id, code FROM areas WHERE deleted_at IS NULL`);
    const areaByCode = new Map(areas.map((a) => [a.code.toUpperCase(), a.id]));
    const result: ImportResult = { total: rows.length, created: 0, updated: 0, errors: [], dryRun };
    const seen = new Set<string>();
    const valid: { r: Record<string, string>; areaId: string; lat: number; lng: number }[] = [];
    for (const r of rows) {
      const e: string[] = [];
      if (!r.code) e.push('code required'); else if (seen.has(r.code)) e.push('duplicate code in file'); else seen.add(r.code);
      if (!r.nameAr) e.push('nameAr required');
      const lat = Number(r.lat); const lng = Number(r.lng);
      if (!Number.isFinite(lat) || lat < -90 || lat > 90) e.push('invalid lat');
      if (!Number.isFinite(lng) || lng < -180 || lng > 180) e.push('invalid lng');
      const areaId = areaByCode.get((r.areaCode ?? '').toUpperCase());
      if (!areaId) e.push(`unknown areaCode ${r.areaCode ?? ''}`);
      if (r.geofenceRadiusM && (!Number.isInteger(Number(r.geofenceRadiusM)) || +r.geofenceRadiusM < 10 || +r.geofenceRadiusM > 5000)) e.push('geofenceRadiusM must be 10-5000');
      if (r.status && !['ACTIVE', 'INACTIVE'].includes(r.status)) e.push('status must be ACTIVE/INACTIVE');
      if (!e.length && areaId && !(await this.validateInsideArea(areaId, lat, lng))) e.push('location outside area boundary');
      if (e.length) result.errors.push({ row: Number(r.__row), errors: e });
      else valid.push({ r, areaId: areaId!, lat, lng });
    }
    if (result.errors.length || dryRun) {
      if (dryRun) for (const v of valid) (await this.ds.query(`SELECT 1 FROM branches WHERE code = $1`, [v.r.code])).length ? result.updated++ : result.created++;
      return result;
    }
    await this.ds.transaction(async (em) => {
      for (const { r, areaId, lat, lng } of valid) {
        const [x] = await em.query(
          `INSERT INTO branches (code, name_ar, name_en, chain, address, location, geofence_radius_m, area_id, status, visit_requirements, created_by)
           VALUES ($1,$2,$3,$4,$5, ST_SetSRID(ST_MakePoint($6,$7),4326), $8,$9,$10,$11,$12)
           ON CONFLICT (code) DO UPDATE SET name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, chain=EXCLUDED.chain, address=EXCLUDED.address, location=EXCLUDED.location,
             geofence_radius_m=EXCLUDED.geofence_radius_m, area_id=EXCLUDED.area_id, status=EXCLUDED.status, visit_requirements=EXCLUDED.visit_requirements, updated_at=now(), deleted_at=NULL
           RETURNING (xmax = 0) AS inserted`,
          [r.code, r.nameAr, r.nameEn ?? null, r.chain ?? null, r.address ?? null, lng, lat, Number(r.geofenceRadiusM ?? 150), areaId, r.status ?? 'ACTIVE',
            JSON.stringify(r.minDurationMinutes ? { minDurationMinutes: Number(r.minDurationMinutes) } : {}), actor.id]);
        x.inserted ? result.created++ : result.updated++;
      }
      await this.audit.log({ actor, action: 'BRANCHES_IMPORTED', entityType: 'branch', newState: { created: result.created, updated: result.updated } }, em);
    });
    return result;
  }
}

@ApiTags('branches') @ApiBearerAuth()
@Controller('branches')
export class BranchesController {
  constructor(private branches: BranchesService) {}
  @Get() @RequirePermissions('branches.view') list(@Query() q: BranchQuery, @CurrentUser() u: AuthUser) { return this.branches.list(q, u); }
  @Get('import/template') @RequirePermissions('branches.manage')
  async template(@Res() res: Response) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="branches-import-template.xlsx"');
    res.send(await this.branches.template());
  }
  @Post('import') @RequirePermissions('branches.manage') @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  import(@UploadedFile() file: Express.Multer.File, @Query() q: ImportQuery, @CurrentUser() u: AuthUser) {
    if (!file) throw new AppException('VALIDATION_FAILED', { file: 'xlsx file required' });
    return this.branches.import(file.buffer, q.dryRun === 'true', u);
  }
  @Get(':id') @RequirePermissions('branches.view') get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.branches.get(id, u); }
  @Post() @RequirePermissions('branches.manage') create(@Body() dto: BranchDto, @CurrentUser() u: AuthUser) { return this.branches.create(dto, u); }
  @Patch(':id') @RequirePermissions('branches.manage') update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: BranchDto, @CurrentUser() u: AuthUser) { return this.branches.update(id, dto, u); }
  @Delete(':id') @RequirePermissions('branches.manage') remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.branches.remove(id, u); }
  @Put(':id/assortment') @RequirePermissions('branches.manage') assortment(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AssortmentDto, @CurrentUser() u: AuthUser) { return this.branches.setAssortment(id, dto.skuIds, u); }
}

@Module({ controllers: [BranchesController], providers: [BranchesService] })
export class BranchesModule {}
