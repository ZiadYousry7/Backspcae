import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity('audit_logs')
@Index(['entityType', 'entityId'])
@Index(['actorId', 'createdAt'])
@Index(['action', 'createdAt'])
export class AuditLog {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', nullable: true }) actorId: string | null;
  @Column({ type: 'varchar', length: 60, nullable: true }) actorUsername: string | null;
  @Column({ type: 'varchar', length: 60 }) action: string;
  @Column({ type: 'varchar', length: 40, nullable: true }) entityType: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) entityId: string | null;
  @Column({ type: 'jsonb', nullable: true }) previousState: any;
  @Column({ type: 'jsonb', nullable: true }) newState: any;
  @Column({ type: 'varchar', length: 128, nullable: true }) deviceId: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip: string | null;
  @Column({ type: 'text', nullable: true }) userAgent: string | null;
  @Column({ type: 'varchar', length: 10, default: 'SUCCESS' }) result: 'SUCCESS' | 'FAILURE' | 'DENIED';
  @Column({ type: 'text', nullable: true }) reason: string | null;
  @Index() @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum AlertSeverity { INFO = 'INFO', WARNING = 'WARNING', HIGH = 'HIGH', CRITICAL = 'CRITICAL' }

@Entity('alerts')
@Index(['status', 'createdAt'])
@Index(['type', 'createdAt'])
export class Alert {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 40 }) type: string;
  @Column({ type: 'varchar', length: 10 }) severity: AlertSeverity;
  @Column({ type: 'varchar', length: 200 }) titleAr: string;
  @Column({ type: 'varchar', length: 200 }) titleEn: string;
  @Column({ type: 'text', nullable: true }) message: string | null;
  @Index() @Column({ type: 'uuid', nullable: true }) subjectUserId: string | null;
  @Column({ type: 'uuid', nullable: true }) areaId: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) entityType: string | null;
  @Column({ type: 'uuid', nullable: true }) entityId: string | null;
  @Column({ type: 'varchar', length: 120, nullable: true }) dedupeKey: string | null;
  @Column({ type: 'varchar', length: 15, default: 'OPEN' }) status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  @Column({ type: 'uuid', nullable: true }) acknowledgedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) acknowledgedAt: Date | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('notifications')
@Index(['recipientId', 'readAt'])
export class Notification {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') recipientId: string;
  @Column({ type: 'uuid', nullable: true }) alertId: string | null;
  @Column({ type: 'varchar', length: 40 }) type: string;
  @Column({ type: 'varchar', length: 10 }) severity: string;
  @Column({ type: 'varchar', length: 200 }) titleAr: string;
  @Column({ type: 'varchar', length: 200 }) titleEn: string;
  @Column({ type: 'text', nullable: true }) body: string | null;
  @Column({ type: 'jsonb', nullable: true }) data: Record<string, unknown> | null;
  @Column({ type: 'varchar', length: 10, default: 'IN_APP' }) channel: string;
  @Column({ type: 'varchar', length: 12, default: 'STORED' }) pushStatus: string;
  @Column({ type: 'timestamptz', nullable: true }) readAt: Date | null;
  @Index() @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum ApprovalType { DEVICE_REGISTRATION = 'DEVICE_REGISTRATION', DEVICE_CHANGE = 'DEVICE_CHANGE', VISIT_EXCEPTION = 'VISIT_EXCEPTION' }

@Entity('approvals')
@Index(['type', 'status'])
export class Approval {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'varchar', length: 25 }) type: ApprovalType;
  @Column({ type: 'varchar', length: 10, default: 'PENDING' }) status: 'PENDING' | 'APPROVED' | 'REJECTED';
  @Column('uuid') requestedBy: string;
  @Column({ type: 'varchar', length: 30 }) entityType: string;
  @Column('uuid') entityId: string;
  @Column({ type: 'jsonb', nullable: true }) payload: Record<string, unknown> | null;
  @Column({ type: 'text', nullable: true }) reason: string | null;
  @Column({ type: 'uuid', nullable: true }) decidedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) decidedAt: Date | null;
  @Column({ type: 'text', nullable: true }) decisionNote: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('system_settings')
export class SystemSetting {
  @PrimaryColumn({ type: 'varchar', length: 80 }) key: string;
  @Column({ type: 'jsonb' }) value: any;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ type: 'varchar', length: 30, default: 'general' }) category: string;
  @Column({ type: 'uuid', nullable: true }) updatedBy: string | null;
  @UpdateDateColumn({ type: 'timestamptz' }) updatedAt: Date;
}
