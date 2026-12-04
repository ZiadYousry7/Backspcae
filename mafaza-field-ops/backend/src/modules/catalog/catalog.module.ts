import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post, Query, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUrl, IsUUID, Length, Matches, Min, ValidateNested } from 'class-validator';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { PageQuery, paged, sortClause } from '../../common/pagination';
import { buildTemplate, ImportResult, readSheet } from '../../common/excel';
import { Product, ProductCategory, RecordStatus, Sku, Unit } from '../../database/entities';

class CategoryDto {
  @ApiProperty() @IsString() @Length(1, 30) code: string;
  @ApiProperty() @IsString() @Length(2, 120) nameAr: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() parentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: RecordStatus;
}
class UnitDto {
  @ApiProperty() @IsString() @Matches(/^[A-Z][A-Z0-9_]{0,14}$/) code: string;
  @ApiProperty() @IsString() @Length(1, 50) nameAr: string;
  @ApiProperty() @IsString() @Length(1, 50) nameEn: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() allowsDecimal?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
class SkuDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() id?: string;
  @ApiProperty() @IsString() @Length(1, 40) skuCode: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[0-9A-Za-z-]{4,40}$/) barcode?: string;
  @ApiProperty() @IsString() unitCode: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) packSize?: number;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: RecordStatus;
}
class ProductDto {
  @ApiProperty() @IsString() @Length(1, 40) code: string;
  @ApiProperty() @IsString() @Length(2, 200) nameAr: string;
  @ApiProperty() @IsString() @Length(2, 200) nameEn: string;
  @ApiProperty() @IsUUID() categoryId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() brand?: string;
  @ApiPropertyOptional() @IsOptional() @IsUrl({ require_tld: false }) imageUrl?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: RecordStatus;
  @ApiPropertyOptional({ type: [SkuDto] }) @IsOptional() @IsArray() @ValidateNested({ each: true }) @Type(() => SkuDto) skus?: SkuDto[];
}
class ProductQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'INACTIVE']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() brand?: string;
}
class StatusDto { @ApiProperty() @IsIn(['ACTIVE', 'INACTIVE']) status: RecordStatus; }

const COLS = [
  { key: 'productCode', header: 'productCode', example: 'P-1001', note: 'Required. Rows with the same productCode create one product with several SKUs' },
  { key: 'nameAr', header: 'nameAr', example: 'أرز مفازة ممتاز', width: 30 },
  { key: 'nameEn', header: 'nameEn', example: 'Mafaza Premium Rice', width: 30 },
  { key: 'categoryCode', header: 'categoryCode', example: 'RICE', note: 'Existing category code' },
  { key: 'brand', header: 'brand', example: 'Mafaza' },
  { key: 'skuCode', header: 'skuCode', example: 'SKU-1001-1KG', note: 'Unique SKU code (required)' },
  { key: 'barcode', header: 'barcode', example: '6221234567890' },
  { key: 'unitCode', header: 'unitCode', example: 'PCS', note: 'KG, PCS, PACK, BOX, LITER or configured unit' },
  { key: 'packSize', header: 'packSize', example: 1 },
  { key: 'status', header: 'status', example: 'ACTIVE' },
];

@Injectable()
export class CatalogService {
  constructor(private ds: DataSource, private audit: AuditService) {}

  categories() {
    return this.ds.query(`SELECT c.id, c.code, c.name_ar AS "nameAr", c.name_en AS "nameEn", c.parent_id AS "parentId", c.status,
      (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.deleted_at IS NULL) AS "productCount" FROM product_categories c WHERE c.deleted_at IS NULL ORDER BY c.code`);
  }
  async saveCategory(dto: CategoryDto, actor: AuthUser, id?: string) {
    const repo = this.ds.getRepository(ProductCategory);
    const saved = id ? (await repo.update(id, dto), { id }) : await repo.save({ ...dto, parentId: dto.parentId ?? null, nameEn: dto.nameEn ?? null });
    await this.audit.log({ actor, action: id ? 'CATEGORY_UPDATED' : 'CATEGORY_CREATED', entityType: 'category', entityId: saved.id, newState: dto });
    return { id: saved.id };
  }
  async removeCategory(id: string, actor: AuthUser) {
    const used = await this.ds.query(`SELECT 1 FROM products WHERE category_id = $1 AND deleted_at IS NULL LIMIT 1`, [id]);
    if (used.length) throw new AppException('CONFLICT', { reason: 'category has products' });
    await this.ds.getRepository(ProductCategory).softDelete(id);
    await this.audit.log({ actor, action: 'CATEGORY_DELETED', entityType: 'category', entityId: id });
    return { id };
  }

  units() { return this.ds.getRepository(Unit).find({ order: { code: 'ASC' } }); }
  async saveUnit(dto: UnitDto, actor: AuthUser) {
    await this.ds.getRepository(Unit).save({ ...dto, allowsDecimal: dto.allowsDecimal ?? false, active: dto.active ?? true });
    await this.audit.log({ actor, action: 'UNIT_SAVED', entityType: 'unit', entityId: dto.code, newState: dto });
    return { code: dto.code };
  }

  async products(q: ProductQuery) {
    const p: unknown[] = [];
    const w = ['p.deleted_at IS NULL'];
    if (q.categoryId) { p.push(q.categoryId); w.push(`p.category_id = $${p.length}`); }
    if (q.status) { p.push(q.status); w.push(`p.status = $${p.length}`); }
    if (q.brand) { p.push(q.brand); w.push(`p.brand = $${p.length}`); }
    if (q.search) { p.push(`%${q.search}%`); w.push(`(p.code ILIKE $${p.length} OR p.name_ar ILIKE $${p.length} OR p.name_en ILIKE $${p.length} OR EXISTS (SELECT 1 FROM skus s WHERE s.product_id = p.id AND (s.sku_code ILIKE $${p.length} OR s.barcode ILIKE $${p.length})))`); }
    const [col, dir] = sortClause(q, { code: 'p.code', name: 'p.name_ar', brand: 'p.brand', createdAt: 'p.created_at' }, 'p.code');
    const [{ count }] = await this.ds.query(`SELECT count(*)::int AS count FROM products p WHERE ${w.join(' AND ')}`, p);
    p.push(q.pageSize, (q.page - 1) * q.pageSize);
    const items = await this.ds.query(
      `SELECT p.id, p.code, p.name_ar AS "nameAr", p.name_en AS "nameEn", p.category_id AS "categoryId", c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn",
              p.brand, p.image_url AS "imageUrl", p.status, p.created_at AS "createdAt",
              COALESCE((SELECT json_agg(json_build_object('id', s.id, 'skuCode', s.sku_code, 'barcode', s.barcode, 'unitCode', s.unit_code, 'packSize', s.pack_size, 'status', s.status) ORDER BY s.sku_code)
                 FROM skus s WHERE s.product_id = p.id AND s.deleted_at IS NULL), '[]') AS skus
         FROM products p JOIN product_categories c ON c.id = p.category_id WHERE ${w.join(' AND ')} ORDER BY ${col} ${dir} LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
    return paged(items, count, q);
  }

  async skus(search?: string) {
    const p: unknown[] = [];
    let w = `s.deleted_at IS NULL AND p.deleted_at IS NULL`;
    if (search) { p.push(`%${search}%`); w += ` AND (s.sku_code ILIKE $1 OR s.barcode ILIKE $1 OR p.name_ar ILIKE $1 OR p.name_en ILIKE $1)`; }
    return this.ds.query(
      `SELECT s.id, s.sku_code AS "skuCode", s.barcode, s.unit_code AS "unitCode", s.status, p.id AS "productId", p.name_ar AS "nameAr", p.name_en AS "nameEn", p.brand, c.name_ar AS "categoryNameAr", c.name_en AS "categoryNameEn"
         FROM skus s JOIN products p ON p.id = s.product_id JOIN product_categories c ON c.id = p.category_id WHERE ${w} ORDER BY s.sku_code LIMIT 1000`, p);
  }

  private async assertUnit(code: string) {
    const u = await this.ds.getRepository(Unit).findOne({ where: { code } });
    if (!u || !u.active) throw new AppException('VALIDATION_FAILED', { unitCode: `unknown or inactive unit ${code}` });
  }

  async saveProduct(dto: ProductDto, actor: AuthUser, id?: string) {
    for (const s of dto.skus ?? []) await this.assertUnit(s.unitCode);
    return this.ds.transaction(async (em) => {
      const { skus, ...fields } = dto;
      let productId = id;
      let before: unknown = null;
      if (id) {
        before = await em.getRepository(Product).findOne({ where: { id } });
        if (!before) throw new AppException('NOT_FOUND');
        await em.getRepository(Product).update(id, { ...fields, brand: fields.brand ?? null, imageUrl: fields.imageUrl ?? null });
      } else {
        productId = (await em.getRepository(Product).save({ ...fields, brand: fields.brand ?? null, imageUrl: fields.imageUrl ?? null })).id;
      }
      for (const s of skus ?? []) {
        if (s.id) await em.getRepository(Sku).update({ id: s.id, productId }, { skuCode: s.skuCode, barcode: s.barcode ?? null, unitCode: s.unitCode, packSize: s.packSize?.toString() ?? null, status: s.status ?? RecordStatus.ACTIVE });
        else await em.getRepository(Sku).save({ productId, skuCode: s.skuCode, barcode: s.barcode ?? null, unitCode: s.unitCode, packSize: s.packSize?.toString() ?? null, status: s.status ?? RecordStatus.ACTIVE });
      }
      await this.audit.log({ actor, action: id ? 'PRODUCT_UPDATED' : 'PRODUCT_CREATED', entityType: 'product', entityId: productId!, previousState: before, newState: dto }, em);
      return { id: productId };
    });
  }

  async setProductStatus(id: string, status: RecordStatus, actor: AuthUser) {
    await this.ds.getRepository(Product).update(id, { status });
    if (status === RecordStatus.INACTIVE) await this.ds.getRepository(Sku).update({ productId: id }, { status });
    await this.audit.log({ actor, action: `PRODUCT_${status}`, entityType: 'product', entityId: id });
    return { id, status };
  }
  async setSkuStatus(id: string, status: RecordStatus, actor: AuthUser) {
    const r = await this.ds.getRepository(Sku).update(id, { status });
    if (!r.affected) throw new AppException('NOT_FOUND');
    await this.audit.log({ actor, action: `SKU_${status}`, entityType: 'sku', entityId: id });
    return { id, status };
  }

  template() {
    return buildTemplate('Products', COLS, [
      'Mafaza Field Operations - Product / SKU import template',
      'One row per SKU. Rows sharing a productCode belong to the same product.',
      'Required: productCode, nameAr, nameEn, categoryCode, skuCode, unitCode. Existing codes are updated.',
    ]);
  }

  async import(buffer: Buffer, dryRun: boolean, actor: AuthUser): Promise<ImportResult> {
    const rows = await readSheet(buffer);
    const cats = new Map<string, string>((await this.ds.query(`SELECT id, code FROM product_categories WHERE deleted_at IS NULL`)).map((c: { id: string; code: string }) => [c.code.toUpperCase(), c.id]));
    const units = new Set<string>((await this.ds.query(`SELECT code FROM units WHERE active`)).map((u: { code: string }) => u.code));
    const res: ImportResult = { total: rows.length, created: 0, updated: 0, errors: [], dryRun };
    const skuSeen = new Set<string>();
    for (const r of rows) {
      const e: string[] = [];
      for (const k of ['productCode', 'nameAr', 'nameEn', 'categoryCode', 'skuCode', 'unitCode']) if (!r[k]) e.push(`${k} required`);
      if (r.categoryCode && !cats.has(r.categoryCode.toUpperCase())) e.push(`unknown categoryCode ${r.categoryCode}`);
      if (r.unitCode && !units.has(r.unitCode.toUpperCase())) e.push(`unknown unitCode ${r.unitCode}`);
      if (r.skuCode && skuSeen.has(r.skuCode)) e.push('duplicate skuCode in file'); else if (r.skuCode) skuSeen.add(r.skuCode);
      if (r.packSize && !Number.isFinite(Number(r.packSize))) e.push('packSize must be numeric');
      if (r.status && !['ACTIVE', 'INACTIVE'].includes(r.status)) e.push('invalid status');
      if (e.length) res.errors.push({ row: Number(r.__row), errors: e });
    }
    if (res.errors.length || dryRun) return res;
    await this.ds.transaction(async (em) => {
      for (const r of rows) {
        const [prod] = await em.query(
          `INSERT INTO products (code, name_ar, name_en, category_id, brand, status) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (code) DO UPDATE SET name_ar=EXCLUDED.name_ar, name_en=EXCLUDED.name_en, category_id=EXCLUDED.category_id, brand=EXCLUDED.brand, updated_at=now(), deleted_at=NULL RETURNING id`,
          [r.productCode, r.nameAr, r.nameEn, cats.get(r.categoryCode.toUpperCase()), r.brand ?? null, r.status ?? 'ACTIVE']);
        const [x] = await em.query(
          `INSERT INTO skus (product_id, sku_code, barcode, unit_code, pack_size, status) VALUES ($1,$2,$3,$4,$5,$6)
           ON CONFLICT (sku_code) DO UPDATE SET product_id=EXCLUDED.product_id, barcode=EXCLUDED.barcode, unit_code=EXCLUDED.unit_code, pack_size=EXCLUDED.pack_size, status=EXCLUDED.status, updated_at=now(), deleted_at=NULL
           RETURNING (xmax = 0) AS inserted`,
          [prod.id, r.skuCode, r.barcode ?? null, r.unitCode.toUpperCase(), r.packSize ?? null, r.status ?? 'ACTIVE']);
        x.inserted ? res.created++ : res.updated++;
      }
      await this.audit.log({ actor, action: 'PRODUCTS_IMPORTED', entityType: 'product', newState: { created: res.created, updated: res.updated } }, em);
    });
    return res;
  }
}

@ApiTags('products') @ApiBearerAuth()
@Controller()
export class CatalogController {
  constructor(private c: CatalogService) {}
  @Get('categories') @RequirePermissions('products.view') categories() { return this.c.categories(); }
  @Post('categories') @RequirePermissions('products.manage') createCategory(@Body() d: CategoryDto, @CurrentUser() u: AuthUser) { return this.c.saveCategory(d, u); }
  @Patch('categories/:id') @RequirePermissions('products.manage') updateCategory(@Param('id', ParseUUIDPipe) id: string, @Body() d: CategoryDto, @CurrentUser() u: AuthUser) { return this.c.saveCategory(d, u, id); }
  @Delete('categories/:id') @RequirePermissions('products.manage') removeCategory(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.c.removeCategory(id, u); }
  @Get('units') @RequirePermissions('products.view') units() { return this.c.units(); }
  @Post('units') @RequirePermissions('products.manage') saveUnit(@Body() d: UnitDto, @CurrentUser() u: AuthUser) { return this.c.saveUnit(d, u); }
  @Get('products') @RequirePermissions('products.view') products(@Query() q: ProductQuery) { return this.c.products(q); }
  @Get('products/import/template') @RequirePermissions('products.manage')
  async template(@Res() res: Response) {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="products-import-template.xlsx"');
    res.send(await this.c.template());
  }
  @Post('products/import') @RequirePermissions('products.manage') @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }))
  import(@UploadedFile() file: Express.Multer.File, @Query('dryRun') dryRun: string, @CurrentUser() u: AuthUser) {
    if (!file) throw new AppException('VALIDATION_FAILED', { file: 'xlsx file required' });
    return this.c.import(file.buffer, dryRun === 'true', u);
  }
  @Post('products') @RequirePermissions('products.manage') createProduct(@Body() d: ProductDto, @CurrentUser() u: AuthUser) { return this.c.saveProduct(d, u); }
  @Patch('products/:id') @RequirePermissions('products.manage') updateProduct(@Param('id', ParseUUIDPipe) id: string, @Body() d: ProductDto, @CurrentUser() u: AuthUser) { return this.c.saveProduct(d, u, id); }
  @Post('products/:id/status') @RequirePermissions('products.manage') productStatus(@Param('id', ParseUUIDPipe) id: string, @Body() d: StatusDto, @CurrentUser() u: AuthUser) { return this.c.setProductStatus(id, d.status, u); }
  @Get('skus') @RequirePermissions('products.view') skus(@Query('search') s?: string) { return this.c.skus(s); }
  @Post('skus/:id/status') @RequirePermissions('products.manage') skuStatus(@Param('id', ParseUUIDPipe) id: string, @Body() d: StatusDto, @CurrentUser() u: AuthUser) { return this.c.setSkuStatus(id, d.status, u); }
}

@Module({ controllers: [CatalogController], providers: [CatalogService] })
export class CatalogModule {}
