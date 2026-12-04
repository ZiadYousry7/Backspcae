import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { PermissionCode } from './permissions';

export const IS_PUBLIC = 'isPublic';
export const PERMS_KEY = 'requiredPermissions';

/** Route does not require authentication. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Route requires ALL of the listed permissions. */
export const RequirePermissions = (...perms: PermissionCode[]) => SetMetadata(PERMS_KEY, perms);

export interface AuthUser {
  id: string;
  username: string;
  userType: string;
  fullNameAr: string;
  fullNameEn: string | null;
  permissions: Set<string>;
  client: 'WEB' | 'MOBILE';
  deviceId: string | null;
  familyId: string;
}

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest().user);

export interface RequestMeta { ip: string | null; userAgent: string | null; deviceUid: string | null }
export const ReqMeta = createParamDecorator((_: unknown, ctx: ExecutionContext): RequestMeta => {
  const r = ctx.switchToHttp().getRequest();
  return { ip: r.ip ?? null, userAgent: r.headers['user-agent'] ?? null, deviceUid: r.headers['x-device-id'] ?? null };
});
