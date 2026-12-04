import { Column, CreateDateColumn, DeleteDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { BaseEntityWithTimestamps, GeoPoint, GeoPolygon } from './base';
import { User } from './identity.entities';

export enum BoundaryType { POLYGON = 'POLYGON', CIRCLE = 'CIRCLE' }
export enum RecordStatus { ACTIVE = 'ACTIVE', INACTIVE = 'INACTIVE' }

@Entity('areas')
export class Area extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 30 }) code: string;
  @Column({ type: 'varchar', length: 150 }) nameAr: string;
  @Column({ type: 'varchar', length: 150, nullable: true }) nameEn: string | null;
  /** Business classification, e.g. CITY, DISTRICT, ZONE, CUSTOM */
  @Column({ type: 'varchar', length: 30, default: 'ZONE' }) areaType: string;
  @Column({ type: 'varchar', length: 10 }) boundaryType: BoundaryType;
  /** Always populated: polygon as drawn, or circle materialised as polygon. Used for all geofence checks. */
  @Index({ spatial: true })
  @Column({ type: 'geometry', spatialFeatureType: 'MultiPolygon', srid: 4326 }) boundary: GeoPolygon;
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326, nullable: true }) center: GeoPoint | null;
  @Column({ type: 'double precision', nullable: true }) radiusM: number | null;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE }) status: RecordStatus;
  @Column({ default: 1 }) version: number;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}

@Entity('area_versions')
@Index(['areaId', 'version'], { unique: true })
export class AreaVersion {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') areaId: string;
  @ManyToOne(() => Area) @JoinColumn({ name: 'area_id' }) area?: Area;
  @Column() version: number;
  @Column({ type: 'geometry', spatialFeatureType: 'MultiPolygon', srid: 4326 }) boundary: GeoPolygon;
  @Column({ type: 'jsonb' }) snapshot: Record<string, unknown>;
  @Column({ type: 'uuid', nullable: true }) changedBy: string | null;
  @Column({ type: 'text', nullable: true }) changeReason: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

export enum AssignmentRole { COORDINATOR = 'COORDINATOR', SUPERVISOR = 'SUPERVISOR' }

/** Historical assignment records. effectiveTo = null means current. */
@Entity('area_assignments')
@Index(['userId', 'effectiveTo'])
@Index(['areaId', 'effectiveTo'])
export class AreaAssignment {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column('uuid') areaId: string;
  @ManyToOne(() => Area) @JoinColumn({ name: 'area_id' }) area?: Area;
  @Column('uuid') userId: string;
  @ManyToOne(() => User) @JoinColumn({ name: 'user_id' }) user?: User;
  @Column({ type: 'varchar', length: 15 }) assignmentRole: AssignmentRole;
  @Column({ type: 'timestamptz' }) effectiveFrom: Date;
  @Column({ type: 'timestamptz', nullable: true }) effectiveTo: Date | null;
  @Column({ type: 'uuid', nullable: true }) assignedBy: string | null;
  @CreateDateColumn({ type: 'timestamptz' }) createdAt: Date;
}

@Entity('branches')
export class Branch extends BaseEntityWithTimestamps {
  @Index({ unique: true }) @Column({ type: 'varchar', length: 30 }) code: string;
  @Column({ type: 'varchar', length: 150 }) nameAr: string;
  @Column({ type: 'varchar', length: 150, nullable: true }) nameEn: string | null;
  /** Retail chain / customer name */
  @Column({ type: 'varchar', length: 100, nullable: true }) chain: string | null;
  @Column({ type: 'text', nullable: true }) address: string | null;
  @Index({ spatial: true })
  @Column({ type: 'geometry', spatialFeatureType: 'Point', srid: 4326 }) location: GeoPoint;
  /** Radius (m) around branch GPS in which a visit may be started / data recorded. */
  @Column({ default: 150 }) geofenceRadiusM: number;
  @Index() @Column('uuid') areaId: string;
  @ManyToOne(() => Area) @JoinColumn({ name: 'area_id' }) area?: Area;
  @Column({ type: 'varchar', length: 10, default: RecordStatus.ACTIVE }) status: RecordStatus;
  /** Visit requirements, e.g. { minDurationMinutes, frequencyPerWeek, notes } */
  @Column({ type: 'jsonb', default: () => `'{}'` }) visitRequirements: Record<string, unknown>;
  @Column({ type: 'uuid', nullable: true }) createdBy: string | null;
  @DeleteDateColumn({ type: 'timestamptz' }) deletedAt: Date | null;
}
