import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { BaseEntityWithTimestamps, GeoPoint } from './base';
import { User } from './identity.entities';
import { Area, Branch } from './geo.entities';

export interface ScheduleDay {
  /** 0 = Sunday ... 6 = Saturday (Africa/Cairo local) */
  day: number;
  start: string; // HH:mm
  end: string; // HH:mm
  breaks?: { start: string; end: string }[];
}

@Entity('work_schedules')
@Index(['coordinatorId', 'status'])
export class WorkSchedule extends BaseEntityWithTimestamps {
  @Column('uuid') coordinatorId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'coordinator_id' }) coordinator?: User;
  @Column({ type: 'uuid', nullable: true }) areaId: string | null;
  @ManyToOne(() => Area) @JoinColumn({ name: 'area_id' }) area?: Area;
  @Column({ type: 'varchar', length: 100 }) name: string;
  @Column({ type: 'varchar', length: 10, default: 'ACTIVE' }) status: 'ACTIVE' | 'INACTIVE';
  @Column({ type: 'date' }) effectiveStart: string;
  @Column({ type: 'date', nullable: true }) effectiveEnd: string | null;
  @Column({ type: 'jsonb' }) days: ScheduleDay[];
  @Column({ default: 1 }) currentVersion: number;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
}

/** Immutable history of every schedule change. */
@Entity('schedule_versions')
@Index(['scheduleId', 'version'], { unique: true })
export class ScheduleVersion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') scheduleId: string;
  @ManyToOne(() => WorkSchedule) @JoinColumn({ name: 'schedule_id' }) schedule?: WorkSchedule;
  @Column() version: number;
  @Column({ type: 'jsonb' }) days: ScheduleDay[];
  @Column({ type: 'date' }) effectiveStart: string;
  @Column({ type: 'date', nullable: true }) effectiveEnd: string | null;
  @Column({ type: 'uuid', nullable: true }) areaId: string | null;
  @Column({ type: 'varchar', length: 10 }) status: string;
  @Column({ type: 'text', nullable: true }) changeReason: string | null;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum ScheduleExceptionType { HOLIDAY = 'HOLIDAY', DAY_OFF = 'DAY_OFF', CUSTOM_HOURS = 'CUSTOM_HOURS', APPROVED_EXCEPTION = 'APPROVED_EXCEPTION' }

/** Holidays (coordinatorId null = company-wide), temporary changes and approved exceptions. */
@Entity('schedule_exceptions')
@Index(['coordinatorId', 'date'])
export class ScheduleException {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', nullable: true }) coordinatorId: string | null;
  @Index() @Column({ type: 'date' }) date: string;
  @Column({ type: 'varchar', length: 25 }) type: ScheduleExceptionType;
  @Column({ type: 'varchar', length: 5, nullable: true }) startTime: string | null;
  @Column({ type: 'varchar', length: 5, nullable: true }) endTime: string | null;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'uuid', nullable: true }) approvedBy: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum SessionStatus { ACTIVE = 'ACTIVE', ENDED = 'ENDED', EXPIRED = 'EXPIRED', REVOKED = 'REVOKED' }

@Entity('work_sessions')
@Index(['userId', 'status'])
@Index('uq_work_sessions_one_active', ['userId'], { unique: true, where: `status = 'ACTIVE'` })
export class WorkSession {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') userId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'user_id' }) user?: User;
  @Column('uuid') deviceId: string;
  @Column('uuid') areaId: string;
  @Column({ type: 'varchar', length: 10, default: SessionStatus.ACTIVE }) status: SessionStatus;
  @Column({ type: 'timestamptz', nullable: true }) loginTime: Date | null;
  @Index() @Column({ type: 'timestamptz' }) startedAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) clientStartedAt: Date | null;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) startLocation: GeoPoint | null;
  @Column({ type: 'double precision', nullable: true }) startAccuracyM: number | null;
  @Column({ type: 'timestamptz' }) expiresAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) endedAt: Date | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) endReason: string | null;
  @Column({ type: 'timestamptz', nullable: true }) lastLocationAt: Date | null;
  @Column({ type: 'varchar', length: 12, default: 'NORMAL' }) riskLevel: string;
  @Column({ type: 'jsonb', nullable: true }) riskReasons: any;
  @Column({ default: 0 }) pendingSyncCount: number;
  @Column({ type: 'timestamptz', nullable: true }) lastSyncAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) lastHeartbeatAt: Date | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) appState: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

/** Limited offline authorization bound to user + device + session. */
@Entity('offline_session_authorizations')
export class OfflineSessionAuthorization {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column('uuid') sessionId: string;
  @ManyToOne(() => WorkSession) @JoinColumn({ name: 'session_id' }) session?: WorkSession;
  @Column('uuid') userId: string;
  @Column('uuid') deviceId: string;
  @Column({ type: 'timestamptz' }) issuedAt: Date;
  @Column({ type: 'timestamptz' }) expiresAt: Date;
  /** Per-session HMAC key, AES-256-GCM encrypted with the server master key. */
  @Column({ type: 'text' }) signingKeyCiphertext: string;
  /** Last verified position of the event hash chain. */
  @Column({ default: 0 }) lastSeq: number;
  @Column({ type: 'varchar', length: 64, default: 'GENESIS' }) lastHash: string;
  @Column({ type: 'timestamptz', nullable: true }) revokedAt: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum PlanStatus { DRAFT = 'DRAFT', PUBLISHED = 'PUBLISHED' }

@Entity('visit_plans')
@Index(['coordinatorId', 'planDate'], { unique: true })
export class VisitPlan extends BaseEntityWithTimestamps {
  @Column('uuid') coordinatorId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'coordinator_id' }) coordinator?: User;
  @Column({ type: 'date' }) planDate: string;
  @Column({ type: 'varchar', length: 10, default: PlanStatus.PUBLISHED }) status: PlanStatus;
  @Column({ type: 'text', nullable: true }) notes: string | null;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
}

export enum ScheduledVisitStatus {
  PLANNED = 'PLANNED', IN_PROGRESS = 'IN_PROGRESS', COMPLETED = 'COMPLETED', MISSED = 'MISSED',
  CANCELLED = 'CANCELLED', RESCHEDULED = 'RESCHEDULED', BRANCH_CLOSED = 'BRANCH_CLOSED',
}

@Entity('scheduled_visits')
@Index(['coordinatorId', 'scheduledDate'])
@Index(['branchId', 'scheduledDate'])
@Index('uq_scheduled_visit_active', ['coordinatorId', 'branchId', 'scheduledDate'], { unique: true, where: `status NOT IN ('CANCELLED','RESCHEDULED')` })
export class ScheduledVisit extends BaseEntityWithTimestamps {
  @Column('uuid') visitPlanId: string;
  @ManyToOne(() => VisitPlan) @JoinColumn({ name: 'visit_plan_id' }) visitPlan?: VisitPlan;
  @Column('uuid') coordinatorId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'coordinator_id' }) coordinator?: User;
  @Column('uuid') branchId: string;
  @ManyToOne(() => Branch) @JoinColumn({ name: 'branch_id' }) branch?: Branch;
  @Column({ type: 'date' }) scheduledDate: string;
  @Column({ type: 'varchar', length: 5 }) scheduledStartTime: string;
  @Column({ type: 'varchar', length: 5 }) scheduledEndTime: string;
  @Column() visitOrder: number;
  @Column({ default: 30 }) expectedDurationMin: number;
  @Index() @Column({ type: 'varchar', length: 15, default: ScheduledVisitStatus.PLANNED }) status: ScheduledVisitStatus;
  @Column({ type: 'varchar', length: 12, default: 'PLANNED' }) source: 'PLANNED' | 'ADDITIONAL';
  @Column({ type: 'uuid', nullable: true }) rescheduledFromId: string | null;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
}

export enum VisitStatus { IN_PROGRESS = 'IN_PROGRESS', COMPLETED = 'COMPLETED', ABORTED = 'ABORTED' }

/** Actual visit execution. */
@Entity('visits')
@Index(['coordinatorId', 'startedAt'])
export class Visit {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column('uuid') scheduledVisitId: string;
  @ManyToOne(() => ScheduledVisit) @JoinColumn({ name: 'scheduled_visit_id' }) scheduledVisit?: ScheduledVisit;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 64 }) clientEventId: string;
  @Column('uuid') coordinatorId: string;
  @Index() @Column('uuid') branchId: string;
  @ManyToOne(() => Branch) @JoinColumn({ name: 'branch_id' }) branch?: Branch;
  @Column('uuid') sessionId: string;
  @Column('uuid') deviceId: string;
  @Column({ type: 'timestamptz' }) startedAt: Date;
  @Column({ type: 'timestamptz' }) startReceivedAt: Date;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 }) startLocation: GeoPoint;
  @Column({ type: 'double precision', nullable: true }) startAccuracyM: number | null;
  @Column({ type: 'double precision' }) startDistanceM: number;
  @Column({ type: 'timestamptz', nullable: true }) completedAt: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) completeReceivedAt: Date | null;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) completeLocation: GeoPoint | null;
  @Column({ type: 'varchar', length: 12, default: VisitStatus.IN_PROGRESS }) status: VisitStatus;
  @Column({ default: false }) isLate: boolean;
  @Column({ default: 0 }) lateMinutes: number;
  @Column({ default: false }) offline: boolean;
  @Column({ type: 'varchar', length: 15, default: 'VERIFIED' }) verificationStatus: 'VERIFIED' | 'REQUIRES_REVIEW';
  @Column({ type: 'varchar', length: 12, default: 'NORMAL' }) riskLevel: string;
  @Column({ type: 'jsonb', nullable: true }) riskReasons: any;
  @Column({ type: 'text', nullable: true }) notes: string | null;
}

export enum VisitExceptionType {
  LATE_ARRIVAL = 'LATE_ARRIVAL', MISSED = 'MISSED', BRANCH_CLOSED = 'BRANCH_CLOSED',
  ADDITIONAL = 'ADDITIONAL', RESCHEDULED = 'RESCHEDULED', CANCELLED = 'CANCELLED',
}

@Entity('visit_exceptions')
export class VisitException {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column('uuid') scheduledVisitId: string;
  @ManyToOne(() => ScheduledVisit) @JoinColumn({ name: 'scheduled_visit_id' }) scheduledVisit?: ScheduledVisit;
  @Column({ type: 'varchar', length: 20 }) type: VisitExceptionType;
  @Column({ type: 'text' }) reason: string;
  @Column({ type: 'uuid', nullable: true }) recordedBy: string | null;
  @Column({ type: 'varchar', length: 12, default: 'SYSTEM' }) source: 'SYSTEM' | 'MANAGEMENT' | 'COORDINATOR';
  @Column({ type: 'jsonb', nullable: true }) metadata: Record<string, unknown> | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}
