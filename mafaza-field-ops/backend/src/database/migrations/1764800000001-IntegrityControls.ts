import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Database-level integrity controls that must hold even if application code is bypassed:
 *  - Accepted field transactions are immutable (only investigation / KPI flags may change), never deleted.
 *  - Audit logs, sync events evidence, location logs, corrections, versions are append-only.
 *  - Data sanity CHECK constraints.
 */
export class IntegrityControls1764800000001 implements MigrationInterface {
  name = 'IntegrityControls1764800000001';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE OR REPLACE FUNCTION mfo_forbid_delete() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'DELETE is not allowed on %', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
      END; $$ LANGUAGE plpgsql;`);

    await q.query(`
      CREATE OR REPLACE FUNCTION mfo_forbid_update() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'UPDATE is not allowed on % (append-only)', TG_TABLE_NAME USING ERRCODE = 'insufficient_privilege';
      END; $$ LANGUAGE plpgsql;`);

    // Field transactions: protect every business column; allow only flag / KPI fields.
    await q.query(`
      CREATE OR REPLACE FUNCTION mfo_protect_field_tx() RETURNS trigger AS $$
      DECLARE
        mutable text[] := ARRAY['flagged','flag_reason','flagged_by','flagged_at','counts_for_kpi','status','accepted_at'];
        o jsonb := to_jsonb(OLD) - mutable;
        n jsonb := to_jsonb(NEW) - mutable;
      BEGIN
        -- Status may only leave REQUIRES_REVIEW (review decision); accepted/rejected records are final.
        IF OLD.status IS DISTINCT FROM NEW.status AND OLD.status <> 'REQUIRES_REVIEW' THEN
          RAISE EXCEPTION 'Status of transaction % is final', OLD.id USING ERRCODE = 'insufficient_privilege';
        END IF;
        IF o IS DISTINCT FROM n THEN
          RAISE EXCEPTION 'Transaction % in % is immutable; use correction_transactions', OLD.id, TG_TABLE_NAME
            USING ERRCODE = 'insufficient_privilege';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql;`);

    for (const t of ['stock_transactions', 'oos_records']) {
      await q.query(`CREATE TRIGGER trg_${t}_protect BEFORE UPDATE ON ${t} FOR EACH ROW EXECUTE FUNCTION mfo_protect_field_tx()`);
      await q.query(`CREATE TRIGGER trg_${t}_nodelete BEFORE DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION mfo_forbid_delete()`);
    }
    for (const t of ['audit_logs', 'correction_transactions', 'area_versions', 'schedule_versions', 'location_logs', 'login_history']) {
      await q.query(`CREATE TRIGGER trg_${t}_noupdate BEFORE UPDATE ON ${t} FOR EACH ROW EXECUTE FUNCTION mfo_forbid_update()`);
      await q.query(`CREATE TRIGGER trg_${t}_nodelete BEFORE DELETE ON ${t} FOR EACH ROW EXECUTE FUNCTION mfo_forbid_delete()`);
    }
    // Sync events: evidence columns immutable, review columns mutable; never deleted.
    await q.query(`
      CREATE OR REPLACE FUNCTION mfo_protect_sync_event() RETURNS trigger AS $$
      DECLARE
        keep text[] := ARRAY['status','result_code','result_message','entity_type','entity_id','reviewed_by','reviewed_at','review_note'];
      BEGIN
        IF (to_jsonb(OLD) - keep) IS DISTINCT FROM (to_jsonb(NEW) - keep) THEN
          RAISE EXCEPTION 'Synchronization evidence is immutable' USING ERRCODE = 'insufficient_privilege';
        END IF;
        RETURN NEW;
      END; $$ LANGUAGE plpgsql;`);
    await q.query(`CREATE TRIGGER trg_sync_events_protect BEFORE UPDATE ON synchronization_events FOR EACH ROW EXECUTE FUNCTION mfo_protect_sync_event()`);
    await q.query(`CREATE TRIGGER trg_sync_events_nodelete BEFORE DELETE ON synchronization_events FOR EACH ROW EXECUTE FUNCTION mfo_forbid_delete()`);

    // Sanity checks
    await q.query(`ALTER TABLE stock_transactions ADD CONSTRAINT chk_stock_qty_non_negative CHECK (quantity >= 0)`);
    await q.query(`ALTER TABLE branches ADD CONSTRAINT chk_branch_radius CHECK (geofence_radius_m BETWEEN 10 AND 5000)`);
    await q.query(`ALTER TABLE areas ADD CONSTRAINT chk_area_boundary_valid CHECK (ST_IsValid(boundary))`);
    await q.query(`ALTER TABLE scheduled_visits ADD CONSTRAINT chk_visit_window CHECK (scheduled_start_time < scheduled_end_time)`);
    await q.query(`ALTER TABLE attachments ADD CONSTRAINT chk_attachment_size CHECK (size_bytes > 0)`);
    await q.query(`ALTER TABLE location_logs ADD CONSTRAINT chk_location_accuracy CHECK (accuracy_m IS NULL OR accuracy_m >= 0)`);
    // Reporting helpers
    await q.query(`CREATE INDEX idx_stock_received ON stock_transactions (received_at)`);
    await q.query(`CREATE INDEX idx_oos_received ON oos_records (received_at)`);
    await q.query(`CREATE INDEX idx_location_logs_received ON location_logs (received_at)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const t of ['stock_transactions', 'oos_records']) {
      await q.query(`DROP TRIGGER IF EXISTS trg_${t}_protect ON ${t}`);
      await q.query(`DROP TRIGGER IF EXISTS trg_${t}_nodelete ON ${t}`);
    }
    for (const t of ['audit_logs', 'correction_transactions', 'area_versions', 'schedule_versions', 'location_logs', 'login_history']) {
      await q.query(`DROP TRIGGER IF EXISTS trg_${t}_noupdate ON ${t}`);
      await q.query(`DROP TRIGGER IF EXISTS trg_${t}_nodelete ON ${t}`);
    }
    await q.query(`DROP TRIGGER IF EXISTS trg_sync_events_protect ON synchronization_events`);
    await q.query(`DROP TRIGGER IF EXISTS trg_sync_events_nodelete ON synchronization_events`);
    await q.query(`ALTER TABLE stock_transactions DROP CONSTRAINT IF EXISTS chk_stock_qty_non_negative`);
    await q.query(`ALTER TABLE branches DROP CONSTRAINT IF EXISTS chk_branch_radius`);
    await q.query(`ALTER TABLE areas DROP CONSTRAINT IF EXISTS chk_area_boundary_valid`);
    await q.query(`ALTER TABLE scheduled_visits DROP CONSTRAINT IF EXISTS chk_visit_window`);
    await q.query(`ALTER TABLE attachments DROP CONSTRAINT IF EXISTS chk_attachment_size`);
    await q.query(`ALTER TABLE location_logs DROP CONSTRAINT IF EXISTS chk_location_accuracy`);
    await q.query(`DROP INDEX IF EXISTS idx_stock_received`);
    await q.query(`DROP INDEX IF EXISTS idx_oos_received`);
    await q.query(`DROP INDEX IF EXISTS idx_location_logs_received`);
    await q.query(`DROP FUNCTION IF EXISTS mfo_protect_sync_event, mfo_protect_field_tx, mfo_forbid_update, mfo_forbid_delete`);
  }
}
