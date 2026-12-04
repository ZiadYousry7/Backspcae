import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, IsUUID, Matches, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { PageQuery } from '../../common/pagination';
import { CorrectionType } from '../../database/entities';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class TxQueryDto extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() skuId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supervisorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACCEPTED', 'REJECTED', 'REQUIRES_REVIEW']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) flagged?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['true', 'false']) offline?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) reason?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) oosType?: string;
  @ApiPropertyOptional({ enum: ['json', 'xlsx', 'csv', 'pdf'] }) @IsOptional() @IsIn(['json', 'xlsx', 'csv', 'pdf']) format?: string;
}

export class FlagDto {
  @ApiProperty() @IsBoolean() flagged: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
export class CorrectionDto {
  @ApiProperty({ enum: ['QUANTITY_CORRECTION', 'INVALIDATE'] }) @IsIn(['QUANTITY_CORRECTION', 'INVALIDATE']) correctionType: CorrectionType;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) quantity?: number;
  @ApiProperty({ description: 'Mandatory justification (min 5 chars)' }) @IsString() @MinLength(5) @MaxLength(1000) reason: string;
}
export class ReviewDecisionDto {
  @ApiProperty({ enum: ['ACCEPT', 'REJECT'] }) @IsIn(['ACCEPT', 'REJECT']) decision: 'ACCEPT' | 'REJECT';
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(1000) note: string;
}
export class SecurityDecisionDto {
  @ApiProperty({ enum: ['REVIEWED', 'DISMISSED'] }) @IsIn(['REVIEWED', 'DISMISSED']) decision: 'REVIEWED' | 'DISMISSED';
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(1000) note: string;
}
export class ApprovalDecisionDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] }) @IsIn(['APPROVED', 'REJECTED']) decision: 'APPROVED' | 'REJECTED';
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(1000) note: string;
}
export class CommentDto {
  @ApiProperty({ enum: ['stock', 'oos', 'visit', 'security_event', 'user', 'scheduled_visit'] }) @IsIn(['stock', 'oos', 'visit', 'security_event', 'user', 'scheduled_visit']) entityType: string;
  @ApiProperty() @IsUUID() entityId: string;
  @ApiProperty() @IsString() @MinLength(1) @MaxLength(2000) body: string;
}

export class PlannedVisitDto {
  @ApiProperty() @IsUUID() branchId: string;
  @ApiProperty({ example: '10:00' }) @Matches(HHMM) startTime: string;
  @ApiProperty({ example: '11:00' }) @Matches(HHMM) endTime: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) visitOrder?: number;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(5) expectedDurationMin?: number;
}
export class CreatePlanDto {
  @ApiProperty() @IsUUID() coordinatorId: string;
  @ApiProperty({ example: '2026-12-05' }) @Matches(DATE) planDate: string;
  @ApiProperty({ type: [PlannedVisitDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(40) @ValidateNested({ each: true }) @Type(() => PlannedVisitDto) visits: PlannedVisitDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class CopyPlanDto {
  @ApiProperty() @IsUUID() coordinatorId: string;
  @ApiProperty() @Matches(DATE) fromDate: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(31) @Matches(DATE, { each: true }) toDates: string[];
}
export class RescheduleDto {
  @ApiProperty() @Matches(DATE) newDate: string;
  @ApiProperty() @Matches(HHMM) startTime: string;
  @ApiProperty() @Matches(HHMM) endTime: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
export class AdditionalVisitDto {
  @ApiProperty() @IsUUID() coordinatorId: string;
  @ApiProperty() @IsUUID() branchId: string;
  @ApiProperty() @Matches(DATE) date: string;
  @ApiProperty() @Matches(HHMM) startTime: string;
  @ApiProperty() @Matches(HHMM) endTime: string;
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
export class VisitExceptionDto {
  @ApiProperty({ enum: ['MISSED', 'BRANCH_CLOSED', 'CANCELLED', 'LATE_ARRIVAL'] }) @IsIn(['MISSED', 'BRANCH_CLOSED', 'CANCELLED', 'LATE_ARRIVAL']) type: 'MISSED' | 'BRANCH_CLOSED' | 'CANCELLED' | 'LATE_ARRIVAL';
  @ApiProperty() @IsString() @MinLength(3) @MaxLength(500) reason: string;
}
export class PlanQueryDto extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) date?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) status?: string;
}
export class SessionQueryDto extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @Matches(DATE) date?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'ENDED', 'EXPIRED', 'REVOKED']) status?: string;
}
export class AlertQueryDto extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsIn(['OPEN', 'ACKNOWLEDGED', 'RESOLVED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) type?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['INFO', 'WARNING', 'HIGH', 'CRITICAL']) severity?: string;
}
export class ReportQueryDto {
  @ApiPropertyOptional({ example: '2026-12-01' }) @IsOptional() @Matches(DATE) from?: string;
  @ApiPropertyOptional({ example: '2026-12-04' }) @IsOptional() @Matches(DATE) to?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() coordinatorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supervisorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() categoryId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() productId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() skuId?: string;
  @ApiPropertyOptional({ enum: ['json', 'xlsx', 'csv', 'pdf'] }) @IsOptional() @IsIn(['json', 'xlsx', 'csv', 'pdf']) format?: string;
}
