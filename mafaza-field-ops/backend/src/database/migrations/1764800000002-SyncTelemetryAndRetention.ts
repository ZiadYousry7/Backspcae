import { MigrationInterface, QueryRunner } from 'typeorm';

/** Sync telemetry on sessions + retention-purge escape hatch for append-only tables (used only by the retention job). */
export class SyncTelemetryAndRetention1764800000002 implements MigrationInterface {
  name = 'SyncTelemetryAndRetention1764800000002';
  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE work_sessions ADD COLUMN pending_sync_count integer NOT NULL DEFAULT 0, ADD COLUMN last_sync_at timestamptz NULL, ADD COLUMN last_heartbeat_at timestamptz NULL, ADD COLUMN app_state varchar(20) NULL`);
    await q.query(`
      CREATE OR REPLACE FUNCTION mfo_forbid_delete() RETURNS trigger AS $$
      BEGIN
        IF current_setting('mfo.retention_purge', true) = 'on' AND TG_TABLE_NAME IN ('location_logs', 'login_history', 'audit_logs') THEN
          RETURN OLD;
        END IF;
        RAISE EXCEPTION 'DELETE is not allowed on %', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
      END; $$ LANGUAGE plpgsql;`);
  }
  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE work_sessions DROP COLUMN pending_sync_count, DROP COLUMN last_sync_at, DROP COLUMN last_heartbeat_at, DROP COLUMN app_state`);
    await q.query(`CREATE OR REPLACE FUNCTION mfo_forbid_delete() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'DELETE is not allowed on %', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege'; END; $$ LANGUAGE plpgsql;`);
  }
}
