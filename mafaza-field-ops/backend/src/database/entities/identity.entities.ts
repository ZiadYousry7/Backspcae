import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, PrimaryGeneratedColumn } from 'typeorm';
import { BaseEntityWithTimestamps } from './base';

export enum UserStatus { ACTIVE = 'ACTIVE', DISABLED = 'DISABLED', LOCKED = 'LOCKED' }
export enum UserType { COORDINATOR = 'COORDINATOR', SUPERVISOR = 'SUPERVISOR', ADMIN = 'ADMIN' }

@Entity('users')
export class User extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 40 }) employeeId: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 60 }) username: string;
  @Column({ type: 'varchar', length: 150 }) fullNameAr: string;
  @Column({ type: 'varchar', length: 150, nullable: true }) fullNameEn: string | null;
  @Column({ type: 'varchar', length: 150, nullable: true }) email: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) phone: string | null;
  @Column({ select: false }) passwordHash: string;
  @Column({ type: 'varchar', length: 20, default: UserStatus.ACTIVE }) status: UserStatus;
  @Column({ type: 'varchar', length: 20 }) userType: UserType;
  @Index() @Column({ type: 'uuid', nullable: true }) supervisorId: string | null;
  @ManyToOne(() => User, { nullable: true }) @JoinColumn({ name: 'supervisor_id' }) supervisor?: User | null;
  @Column({ default: 0 }) failedLoginCount: number;
  @Column({ type: 'timestamptz', nullable: true }) lockedUntil: Date | null;
  @Column({ type: 'timestamptz', nullable: true }) lastLoginAt: Date | null;
  @Column({ default: false }) mustChangePassword: boolean;
  @Column({ type: 'varchar', length: 5, default: 'ar' }) preferredLanguage: string;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}

@Entity('roles')
export class Role extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 50 }) code: string;
  @Column({ type: 'varchar', length: 100 }) nameAr: string;
  @Column({ type: 'varchar', length: 100 }) nameEn: string;
  @Column({ type: 'text', nullable: true }) description: string | null;
  @Column({ default: false }) isSystem: boolean;
}

@Entity('permissions')
export class Permission {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 60 }) code: string;
  @Column({ type: 'varchar', length: 40 }) module: string;
  @Column({ type: 'text' }) description: string;
}

@Entity('role_permissions')
export class RolePermission {
  @PrimaryColumn('uuid') roleId: string;
  @PrimaryColumn('uuid') permissionId: string;
  @ManyToOne(() => Role, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'role_id' }) role?: Role;
  @ManyToOne(() => Permission, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'permission_id' }) permission?: Permission;
}

@Entity('user_roles')
export class UserRole {
  @PrimaryColumn('uuid') userId: string;
  @PrimaryColumn('uuid') roleId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' }) user?: User;
  @ManyToOne(() => Role, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'role_id' }) role?: Role;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('refresh_tokens')
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Index() @Column('uuid') userId: string;
  @ManyToOne(() => User, { onDelete: 'CASCADE' }) @JoinColumn({ name: 'user_id' }) user?: User;
  @Index({ unique: true }) @Column({ type: 'varchar', length: 128 }) tokenHash: string;
  @Index() @Column('uuid') familyId: string;
  @Column({ type: 'uuid', nullable: true }) deviceId: string | null;
  @Column({ type: 'varchar', length: 10 }) client: 'WEB' | 'MOBILE';
  @Column({ type: 'timestamptz' }) expiresAt: Date;
  @Column({ type: 'timestamptz', nullable: true }) revokedAt: Date | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) revokeReason: string | null;
  @Column({ type: 'uuid', nullable: true }) replacedById: string | null;
  @Column({ type: 'varchar', length: 64, nullable: true }) ip: string | null;
  @Column({ type: 'text', nullable: true }) userAgent: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('login_history')
@Index(['userId', 'createdAt'])
export class LoginHistory {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ type: 'uuid', nullable: true }) userId: string | null;
  @Column({ type: 'varchar', length: 60 }) usernameAttempted: string;
  @Column() success: boolean;
  @Column({ type: 'varchar', length: 60, nullable: true }) failureReason: string | null;
  @Column({ type: 'varchar', length: 10 }) client: 'WEB' | 'MOBILE';
  @Column({ type: 'varchar', length: 64, nullable: true }) ip: string | null;
  @Column({ type: 'varchar', length: 128, nullable: true }) deviceUid: string | null;
  @Column({ type: 'double precision', nullable: true }) latitude: number | null;
  @Column({ type: 'double precision', nullable: true }) longitude: number | null;
  @Column({ type: 'double precision', nullable: true }) accuracyM: number | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) riskLevel: string | null;
  @Column({ type: 'jsonb', nullable: true }) riskReasons: any;
  @Index() @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum DeviceStatus { PENDING = 'PENDING', AUTHORIZED = 'AUTHORIZED', REVOKED = 'REVOKED', REJECTED = 'REJECTED' }

@Entity('devices')
@Index('uq_devices_one_authorized_per_user', ['userId'], { unique: true, where: `status = 'AUTHORIZED'` })
@Index('uq_devices_user_uid', ['userId', 'deviceUid'], { unique: true })
export class Device extends BaseEntityWithTimestamps {
  @Index() @Column('uuid') userId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'user_id' }) user?: User;
  @Column({ type: 'varchar', length: 128 }) deviceUid: string;
  @Column({ type: 'varchar', length: 10 }) platform: string;
  @Column({ type: 'varchar', length: 100, nullable: true }) model: string | null;
  @Column({ type: 'varchar', length: 40, nullable: true }) osVersion: string | null;
  @Column({ type: 'varchar', length: 20, nullable: true }) appVersion: string | null;
  @Column({ type: 'varchar', length: 20, default: DeviceStatus.PENDING }) status: DeviceStatus;
  @Column({ type: 'text', nullable: true }) pushToken: string | null;
  @Column({ type: 'varchar', length: 20, default: 'UNVERIFIED' }) attestationStatus: string;
  @Column({ type: 'timestamptz', nullable: true }) lastSeenAt: Date | null;
  @Column({ type: 'uuid', nullable: true }) authorizedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) authorizedAt: Date | null;
  @Column({ type: 'uuid', nullable: true }) revokedBy: string | null;
  @Column({ type: 'timestamptz', nullable: true }) revokedAt: Date | null;
  @Column({ type: 'text', nullable: true }) revokeReason: string | null;
}
