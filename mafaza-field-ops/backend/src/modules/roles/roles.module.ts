import { Body, Controller, Delete, Get, Injectable, Module, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString, Length, Matches } from 'class-validator';
import { DataSource } from 'typeorm';
import { AuthUser, CurrentUser, RequirePermissions } from '../../common/auth/decorators';
import { AuthGuard } from '../../common/auth/auth.guard';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/errors';
import { Permission, Role, RolePermission } from '../../database/entities';

class RoleDto {
  @ApiProperty() @IsString() @Matches(/^[A-Z][A-Z0-9_]{1,49}$/) code: string;
  @ApiProperty() @IsString() @Length(2, 100) nameAr: string;
  @ApiProperty() @IsString() @Length(2, 100) nameEn: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiProperty({ type: [String] }) @IsArray() @IsString({ each: true }) permissions: string[];
}
class UpdateRoleDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 100) nameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 100) nameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() description?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) permissions?: string[];
}

@Injectable()
export class RolesService {
  constructor(private ds: DataSource, private audit: AuditService) {}

  async matrix() {
    const roles = await this.ds.query(
      `SELECT r.id, r.code, r.name_ar AS "nameAr", r.name_en AS "nameEn", r.description, r.is_system AS "isSystem",
              COALESCE((SELECT array_agg(p.code ORDER BY p.code) FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = r.id), '{}') AS permissions,
              (SELECT count(*)::int FROM user_roles ur WHERE ur.role_id = r.id) AS "userCount"
         FROM roles r ORDER BY r.is_system DESC, r.code`);
    const permissions = await this.ds.getRepository(Permission).find({ order: { module: 'ASC', code: 'ASC' } });
    return { roles, permissions };
  }

  private async setPerms(roleId: string, codes: string[]) {
    const perms = codes.length ? await this.ds.getRepository(Permission).createQueryBuilder('p').where('p.code IN (:...codes)', { codes }).getMany() : [];
    if (perms.length !== new Set(codes).size) throw new AppException('VALIDATION_FAILED', { permissions: 'unknown permission code' });
    await this.ds.getRepository(RolePermission).delete({ roleId });
    if (perms.length) await this.ds.getRepository(RolePermission).insert(perms.map((p) => ({ roleId, permissionId: p.id })));
    AuthGuard.invalidate();
  }

  async create(dto: RoleDto, actor: AuthUser) {
    const role = await this.ds.getRepository(Role).save({ code: dto.code, nameAr: dto.nameAr, nameEn: dto.nameEn, description: dto.description ?? null });
    await this.setPerms(role.id, dto.permissions);
    await this.audit.log({ actor, action: 'ROLE_CREATED', entityType: 'role', entityId: role.id, newState: dto });
    return { id: role.id };
  }

  async update(id: string, dto: UpdateRoleDto, actor: AuthUser) {
    const role = await this.ds.getRepository(Role).findOne({ where: { id } });
    if (!role) throw new AppException('NOT_FOUND');
    const before = (await this.matrix()).roles.find((r: { id: string }) => r.id === id);
    if (role.code === 'ADMIN' && dto.permissions && !dto.permissions.includes('roles.manage')) throw new AppException('FORBIDDEN', { reason: 'ADMIN must keep roles.manage' });
    const { permissions, ...fields } = dto;
    if (Object.keys(fields).length) await this.ds.getRepository(Role).update(id, fields);
    if (permissions) await this.setPerms(id, permissions);
    await this.audit.log({ actor, action: 'ROLE_UPDATED', entityType: 'role', entityId: id, previousState: before, newState: dto });
    return { id };
  }

  async remove(id: string, actor: AuthUser) {
    const role = await this.ds.getRepository(Role).findOne({ where: { id } });
    if (!role) throw new AppException('NOT_FOUND');
    if (role.isSystem) throw new AppException('FORBIDDEN', { reason: 'system role' });
    const used = await this.ds.query(`SELECT 1 FROM user_roles WHERE role_id = $1 LIMIT 1`, [id]);
    if (used.length) throw new AppException('CONFLICT', { reason: 'role in use' });
    await this.ds.getRepository(Role).delete(id);
    await this.audit.log({ actor, action: 'ROLE_DELETED', entityType: 'role', entityId: id, previousState: role });
    return { id };
  }
}

@ApiTags('roles') @ApiBearerAuth()
@Controller()
export class RolesController {
  constructor(private roles: RolesService) {}
  @Get('roles') @RequirePermissions('users.view') matrix() { return this.roles.matrix(); }
  @Get('permissions') @RequirePermissions('users.view') async permissions() { return (await this.roles.matrix()).permissions; }
  @Post('roles') @RequirePermissions('roles.manage') create(@Body() dto: RoleDto, @CurrentUser() u: AuthUser) { return this.roles.create(dto, u); }
  @Patch('roles/:id') @RequirePermissions('roles.manage') update(@Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateRoleDto, @CurrentUser() u: AuthUser) { return this.roles.update(id, dto, u); }
  @Delete('roles/:id') @RequirePermissions('roles.manage') remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser) { return this.roles.remove(id, u); }
}

@Module({ controllers: [RolesController], providers: [RolesService] })
export class RolesModule {}
