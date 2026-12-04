import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { GeoPoint } from './base';
import { User } from './identity.entities';
import { Branch } from './geo.entities';
import { Sku } from './catalog.entities';
import { Visit } from './schedule.entities';

export enum RiskLevel { NORMAL = 'NORMAL', WARNING = 'WARNING', SUSPICIOUS = 'SUSPICIOUS', RESTRICTED = 'RESTRICTED' }
export enum TxStatus { ACCEPTED = 'ACCEPTED', REJECTED = 'REJECTED', REQUIRES_REVIEW = 'REQUIRES_REVIEW' }

@Entity('location_logs')
@Index(['userId', 'recordedAt'])
@Index(['sessionId', 'recordedAt'])
export class LocationLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 64 }) clientEventId: string;
  @Column('uuid') userId: string;
  @Column({ type: 'uuid', nullable: true }) sessionId: string | null;
  @Column({ type: 'uuid', nullable: true }) deviceId: string | null;
  @Index({ spatial: true }) @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 }) location: GeoPoint;
  @Column({ type: 'double precision', nullable: true }) accuracyM: number | null;
  @Column({ type: 'double precision', nullable: true }) speedMps: number | null;
  @Column({ type: 'double precision', nullable: true }) heading: number | null;
  @Column({ type: 'double precision', nullable: true }) altitude: number | null;
  @Column({ default: false }) isMocked: boolean;
  @Column({ type: 'varchar', length: 15, default: 'PERIODIC' }) source: string;
  @Column({ type: 'timestamptz' }) recordedAt: Date;
  @Column({ type: 'timestamptz' }) receivedAt: Date;
  @Column({ type: 'boolean', nullable: true }) insideArea: boolean | null;
  @Column({ type: 'varchar', length: 12, default: RiskLevel.NORMAL }) riskLevel: RiskLevel;
  @Column({ type: 'jsonb', nullable: true }) riskReasons: any;
  @Column({ type: 'smallint', nullable: true }) batteryLevel: number | null;
}

export enum AttachmentStatus { PENDING_LINK = 'PENDING_LINK', LINKED = 'LINKED', REJECTED = 'REJECTED', PURGED = 'PURGED' }

@Entity('attachments')
export class Attachment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 64 }) clientAttachmentId: string;
  @Column({ type: 'varchar', length: 20, nullable: true }) ownerType: string | null;
  @Index() @Column({ type: 'uuid', nullable: true }) ownerId: string | null;
  @Column({ type: 'text' }) storageKey: string;
  @Column({ type: 'varchar', length: 50 }) mimeType: string;
  @Column({ type: 'int' }) sizeBytes: number;
  @Column({ type: 'varchar', length: 64 }) sha256: string;
  @Column({ type: 'varchar', length: 64 }) clientSha256: string;
  @Column({ type: 'timestamptz', nullable: true }) capturedAt: Date | null;
  @Column({ type: 'timestamptz' }) uploadedAt: Date;
  @Column('uuid') uploadedBy: string;
  @Column({ type: 'uuid', nullable: true }) deviceId: string | null;
  @Column({ type: 'varchar', length: 15, default: AttachmentStatus.PENDING_LINK }) status: AttachmentStatus;
  @Column({ type: 'varchar', length: 15, default: 'NOT_SCANNED' }) scanStatus: string;
  @Column({ type: 'varchar', length: 20, default: 'CAMERA' }) captureSource: string;
}

abstract class FieldTransaction {
  @PrimaryGeneratedColumn('uuid') id: string;
  /** Client-generated UUID, used as idempotency key. */
  @Index({ unique: true }) @Column({ type: 'varchar', length: 64 }) clientEventId: string;
  @Column('uuid') coordinatorId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'coordinator_id' }) coordinator?: User;
  @Column('uuid') sessionId: string;
  @Column('uuid') visitId: string;
  @ManyToOne(() => Visit) @JoinColumn({ name: 'visit_id' }) visit?: Visit;
  @Column('uuid') branchId: string;
  @ManyToOne(() => Branch) @JoinColumn({ name: 'branch_id' }) branch?: Branch;
  @Column('uuid') skuId: string;
  @ManyToOne(() => Sku) @JoinColumn({ name: 'sku_id' }) sku?: Sku;
  /** Device-reported event time (never overwritten). */
  @Column({ type: 'timestamptz' }) eventAt: Date;
  /** Authoritative server receipt time. */
  @Column({ type: 'timestamptz' }) receivedAt: Date;
  /** Automatic approval time (validation passed). */
  @Column({ type: 'timestamptz', nullable: true }) acceptedAt: Date | null;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 }) location: GeoPoint;
  @Column({ type: 'double precision', nullable: true }) accuracyM: number | null;
  @Column({ type: 'double precision', nullable: true }) distanceToBranchM: number | null;
  @Column('uuid') deviceId: string;
  @Column({ type: 'varchar', length: 16, default: TxStatus.ACCEPTED }) status: TxStatus;
  @Column({ default: false }) offline: boolean;
  @Column({ type: 'varchar', length: 12, default: RiskLevel.NORMAL }) riskLevel: RiskLevel;
  @Column({ type: 'jsonb', nullable: true }) riskReasons: any;
  @Column({ type: 'int', nullable: true }) chainSeq: number | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) eventHash: string | null;
  // ---- investigation / review fields (the only mutable part of a transaction) ----
  @Column({ default: false }) flagged: boolean;
  @Column({ type: 'text', nullable: true }) flagReason: string | null;
  @Column({ type: 'uuid', nullable: true }) flaggedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) flaggedAt: Date | null;
  /** false when invalidated by a correction record -> excluded from official KPIs */
  @Column({ default: true }) countsForKpi: boolean;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('stock_transactions')
@Index(['coordinatorId', 'eventAt'])
@Index(['branchId', 'skuId', 'eventAt'])
@Index(['visitId', 'skuId'])
@Index(['status', 'eventAt'])
export class StockTransaction extends FieldTransaction {
  @Column({ type: 'numeric', precision: 12, scale: 3 }) quantity: string;
  @Column({ type: 'varchar', length: 15 }) unitCode: string;
}

export enum OosReason {
  NOT_AVAILABLE = 'NOT_AVAILABLE', EMPTY_SHELF = 'EMPTY_SHELF', WAREHOUSE_SHORTAGE = 'WAREHOUSE_SHORTAGE',
  DELIVERY_DELAY = 'DELIVERY_DELAY', PRODUCT_DISCONTINUED = 'PRODUCT_DISCONTINUED', NOT_LISTED = 'NOT_LISTED', OTHER = 'OTHER',
}
/** Distinguishes the three OOS situations required by the business. */
export enum OosType { ZERO_PHYSICAL_STOCK = 'ZERO_PHYSICAL_STOCK', NOT_AVAILABLE_FOR_SALE = 'NOT_AVAILABLE_FOR_SALE', NOT_LISTED = 'NOT_LISTED' }

@Entity('oos_records')
@Index(['coordinatorId', 'eventAt'])
@Index(['branchId', 'skuId', 'eventAt'])
@Index(['visitId', 'skuId'])
@Index(['status', 'eventAt'])
export class OosRecord extends FieldTransaction {
  @Column({ type: 'varchar', length: 25 }) reason: OosReason;
  @Column({ type: 'varchar', length: 25 }) oosType: OosType;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column('uuid') attachmentId: string;
  @ManyToOne(() => Attachment) @JoinColumn({ name: 'attachment_id' }) attachment?: Attachment;
}

export enum SyncEventStatus { ACCEPTED = 'ACCEPTED', REJECTED = 'REJECTED', REQUIRES_REVIEW = 'REQUIRES_REVIEW', DUPLICATE = 'DUPLICATE' }

/** Every event received from the mobile outbox, with its integrity evidence and processing result. */
@Entity('synchronization_events')
@Index(['userId', 'receivedAt'])
@Index(['status', 'receivedAt'])
export class SynchronizationEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 64 }) clientEventId: string;
  @Column('uuid') userId: string;
  @Column({ type: 'uuid', nullable: true }) deviceId: string | null;
  @Column({ type: 'uuid', nullable: true }) sessionId: string | null;
  @Column({ type: 'varchar', length: 20 }) eventType: string;
  @Column({ type: 'int' }) seq: number;
  @Column({ type: 'varchar', length: 64 }) prevHash: string;
  @Column({ type: 'varchar', length: 64 }) eventHash: string;
  @Column({ type: 'varchar', length: 64, nullable: true }) signature: string | null;
  @Column({ type: 'jsonb' }) payload: Record<string, unknown>;
  @Column({ type: 'timestamptz' }) eventAt: Date;
  @Column({ type: 'timestamptz' }) receivedAt: Date;
  @Column({ type: 'varchar', length: 16 }) status: SyncEventStatus;
  @Column({ type: 'varchar', length: 60, nullable: true }) resultCode: string | null;
  @Column({ type: 'text', nullable: true }) resultMessage: string | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) entityType: string | null;
  @Column({ type: 'uuid', nullable: true }) entityId: string | null;
  @Column({ type: 'uuid' }) batchId: string;
  @Column({ default: true }) integrityOk: boolean;
  @Column({ type: 'jsonb', nullable: true }) integrityIssues: any;
  @Column({ type: 'uuid', nullable: true }) reviewedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) reviewedAt: Date | null;
  @Column({ type: 'text', nullable: true }) reviewNote: string | null;
}

export enum CorrectionType { QUANTITY_CORRECTION = 'QUANTITY_CORRECTION', INVALIDATE = 'INVALIDATE' }

/** Non-destructive corrections. The original transaction row is never changed. */
@Entity('correction_transactions')
@Index(['originalType', 'originalId'])
export class CorrectionTransaction {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 10 }) originalType: 'STOCK' | 'OOS';
  @Column('uuid') originalId: string;
  @Column({ type: 'varchar', length: 25 }) correctionType: CorrectionType;
  @Column({ type: 'jsonb' }) previousValues: Record<string, unknown>;
  @Column({ type: 'jsonb' }) correctedValues: Record<string, unknown>;
  @Column({ type: 'text' }) reason: string;
  @Column('uuid') createdBy: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('comments')
@Index(['entityType', 'entityId'])
export class Comment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 30 }) entityType: string;
  @Column('uuid') entityId: string;
  @Column('uuid') authorId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'author_id' }) author?: User;
  @Column({ type: 'text' }) body: string;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

/** Every location / device security decision with its reasons. */
@Entity('security_events')
@Index(['userId', 'createdAt'])
@Index(['level', 'createdAt'])
export class SecurityEvent {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', nullable: true }) userId: string | null;
  @ManyToOne(() => User) @JoinColumn({ name: 'user_id' }) user?: User;
  @Column({ type: 'uuid', nullable: true }) deviceId: string | null;
  @Column({ type: 'uuid', nullable: true }) sessionId: string | null;
  @Column({ type: 'varchar', length: 40 }) eventType: string;
  @Column({ type: 'varchar', length: 12 }) level: RiskLevel;
  @Column({ type: 'jsonb' }) reasons: any;
  @Column({ type: 'varchar', length: 30 }) decision: string;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) location: GeoPoint | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) entityType: string | null;
  @Column({ type: 'uuid', nullable: true }) entityId: string | null;
  @Column({ type: 'varchar', length: 15, default: 'OPEN' }) reviewStatus: 'OPEN' | 'REVIEWED' | 'DISMISSED';
  @Column({ type: 'uuid', nullable: true }) reviewedBy: string | null;
  @Column({ type: 'text', nullable: true }) reviewNote: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
