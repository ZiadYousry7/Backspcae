import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { AppException } from '../errors';
import { ALLOW_PENDING_PASSWORD, AuthUser, IS_PUBLIC, PERMS_KEY } from './decorators';
import { User, UserStatus } from '../../database/entities';
import { AuditService } from '../audit/audit.service';

interface CacheEntry { at: number; user: Omit<AuthUser, 'client' | 'deviceId' | 'familyId'> }

/**
 * Global authentication + authorization guard. Server-side only; never trusts the client.
 * Permissions are re-read from the database (30s cache) so revocations take effect quickly.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  private static cache = new Map<string, CacheEntry>();
  static invalidate(userId?: string) { userId ? AuthGuard.cache.delete(userId) : AuthGuard.cache.clear(); }

  constructor(private reflector: Reflector, private jwt: JwtService, private ds: DataSource, private audit: AuditService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()]);
    if (isPublic) return true;
    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new AppException('UNAUTHENTICATED');
    let payload: { sub: string; typ: string; cl: 'WEB' | 'MOBILE'; did?: string; fam: string };
    try {
      payload = await this.jwt.verifyAsync(header.slice(7));
    } catch {
      throw new AppException('TOKEN_INVALID');
    }
    if (payload.typ !== 'access') throw new AppException('TOKEN_INVALID');
    const base = await this.loadUser(payload.sub);
    // Revoked refresh family => access token is revoked too.
    const revoked = await this.ds.query(`SELECT 1 FROM refresh_tokens WHERE family_id = $1 AND revoke_reason IN ('LOGOUT','REUSE','ADMIN','DISABLED') LIMIT 1`, [payload.fam]);
    if (revoked.length) throw new AppException('TOKEN_INVALID');
    const user: AuthUser = { ...base, client: payload.cl, deviceId: payload.did ?? null, familyId: payload.fam };
    req.user = user;
    // A temporary password must be replaced before the account can do anything else (enforced here, not only in the apps).
    if (user.mustChangePassword && !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD, [ctx.getHandler(), ctx.getClass()])) {
      throw new AppException('PASSWORD_CHANGE_REQUIRED');
    }
    const required = this.reflector.getAllAndOverride<string[]>(PERMS_KEY, [ctx.getHandler(), ctx.getClass()]) ?? [];
    const clientPerm = user.client === 'MOBILE' ? 'mobile.access' : 'web.access';
    const missing = [clientPerm, ...required].filter((p) => !user.permissions.has(p));
    if (missing.length) {
      await this.audit.log({ actor: user, action: 'ACCESS_DENIED', entityType: 'route', entityId: `${req.method} ${req.route?.path ?? req.url}`.slice(0, 64), result: 'DENIED', reason: `missing: ${missing.join(',')}`, ip: req.ip });
      throw new AppException('FORBIDDEN', { missing });
    }
    return true;
  }

  private async loadUser(id: string) {
    const hit = AuthGuard.cache.get(id);
    if (hit && Date.now() - hit.at < 30_000) return hit.user;
    const u = await this.ds.getRepository(User).findOne({ where: { id } });
    if (!u || u.status !== UserStatus.ACTIVE) throw new AppException('TOKEN_INVALID');
    const rows: { code: string }[] = await this.ds.query(
      `SELECT DISTINCT p.code FROM user_roles ur JOIN role_permissions rp ON rp.role_id = ur.role_id JOIN permissions p ON p.id = rp.permission_id WHERE ur.user_id = $1`, [id]);
    const user = { id: u.id, username: u.username, userType: u.userType, fullNameAr: u.fullNameAr, fullNameEn: u.fullNameEn, mustChangePassword: u.mustChangePassword, permissions: new Set(rows.map((r) => r.code)) };
    AuthGuard.cache.set(id, { at: Date.now(), user });
    return user;
  }
}
