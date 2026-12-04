import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AuthUser } from '../auth/decorators';
import { AppException } from '../errors';

/**
 * Data scoping: users with `scope.all` see all coordinators; supervisors see only coordinators
 * reporting to them or assigned to areas they supervise.
 */
@Injectable()
export class ScopeService {
  constructor(private ds: DataSource) {}

  /** null = unrestricted */
  async coordinatorIds(user: AuthUser): Promise<string[] | null> {
    if (user.permissions.has('scope.all')) return null;
    const rows: { id: string }[] = await this.ds.query(
      `SELECT id FROM users WHERE supervisor_id = $1 AND deleted_at IS NULL
       UNION
       SELECT aa.user_id AS id FROM area_assignments aa
        WHERE aa.effective_to IS NULL AND aa.assignment_role = 'COORDINATOR'
          AND aa.area_id IN (SELECT area_id FROM area_assignments WHERE user_id = $1 AND effective_to IS NULL AND assignment_role = 'SUPERVISOR')`,
      [user.id]);
    return rows.map((r) => r.id);
  }

  async areaIds(user: AuthUser): Promise<string[] | null> {
    if (user.permissions.has('scope.all')) return null;
    const rows: { id: string }[] = await this.ds.query(
      `SELECT area_id AS id FROM area_assignments WHERE user_id = $1 AND effective_to IS NULL
       UNION SELECT aa.area_id FROM area_assignments aa JOIN users u ON u.id = aa.user_id
        WHERE u.supervisor_id = $1 AND aa.effective_to IS NULL`, [user.id]);
    return rows.map((r) => r.id);
  }

  async assertCoordinator(user: AuthUser, coordinatorId: string) {
    const ids = await this.coordinatorIds(user);
    if (ids && !ids.includes(coordinatorId)) throw new AppException('FORBIDDEN', { reason: 'coordinator outside your scope' });
  }

  /** Returns a SQL fragment + params restricting a coordinator column. */
  async sqlFilter(user: AuthUser, column: string, params: unknown[]): Promise<string> {
    const ids = await this.coordinatorIds(user);
    if (ids === null) return 'TRUE';
    params.push(ids);
    return `${column} = ANY($${params.length}::uuid[])`;
  }
}
