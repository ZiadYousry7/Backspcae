import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, Min, ValidateNested } from 'class-validator';
import { LocationDto, SignalsDto } from '../auth/auth.dto';
import { OosReason, OosType } from '../../database/entities';

const CID = /^[A-Za-z0-9-]{8,64}$/;

export class StartSessionDto {
  @ApiProperty({ type: LocationDto }) @ValidateNested() @Type(() => LocationDto) location: LocationDto;
  @ApiPropertyOptional({ type: SignalsDto }) @IsOptional() @ValidateNested() @Type(() => SignalsDto) signals?: SignalsDto;
}
export class EndSessionDto {
  @ApiPropertyOptional({ type: LocationDto }) @IsOptional() @ValidateNested() @Type(() => LocationDto) location?: LocationDto;
}

class FieldBase {
  @ApiProperty({ description: 'Client UUID used as idempotency key' }) @Matches(CID) clientEventId: string;
  @ApiProperty({ type: LocationDto }) @ValidateNested() @Type(() => LocationDto) location: LocationDto;
  @ApiPropertyOptional({ type: SignalsDto }) @IsOptional() @ValidateNested() @Type(() => SignalsDto) signals?: SignalsDto;
  @ApiPropertyOptional({ description: 'Device event time (defaults to now)' }) @IsOptional() @IsDateString() eventAt?: string;
}
export class StartVisitDto extends FieldBase { @ApiProperty() @IsUUID() scheduledVisitId: string; }
export class CompleteVisitDto extends FieldBase { @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string; }
export class BranchClosedDto extends FieldBase {
  @ApiProperty() @IsUUID() scheduledVisitId: string;
  @ApiProperty() @IsString() @Length(3, 500) reason: string;
}
export class StockDto extends FieldBase {
  @ApiProperty() @IsUUID() visitId: string;
  @ApiProperty() @IsUUID() skuId: string;
  @ApiProperty() @IsNumber() quantity: number;
  @ApiProperty() @IsString() unitCode: string;
}
export class OosDto extends FieldBase {
  @ApiProperty() @IsUUID() visitId: string;
  @ApiProperty() @IsUUID() skuId: string;
  @ApiProperty({ enum: OosReason }) @IsIn(Object.values(OosReason)) reason: OosReason;
  @ApiProperty({ enum: OosType }) @IsIn(Object.values(OosType)) oosType: OosType;
  @ApiPropertyOptional({ description: 'Mandatory photo (uploaded via POST /attachments)' }) @IsOptional() @IsUUID() attachmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class SyncEventDto {
  @ApiProperty() @Matches(CID) clientEventId: string;
  @ApiProperty() @IsInt() @Min(1) seq: number;
  @ApiProperty({ enum: ['VISIT_START', 'VISIT_COMPLETE', 'STOCK', 'OOS', 'BRANCH_CLOSED'] }) @IsIn(['VISIT_START', 'VISIT_COMPLETE', 'STOCK', 'OOS', 'BRANCH_CLOSED']) type: 'VISIT_START' | 'VISIT_COMPLETE' | 'STOCK' | 'OOS' | 'BRANCH_CLOSED';
  @ApiProperty() @IsDateString() eventAt: string;
  @ApiProperty() @IsString() @Length(1, 64) prevHash: string;
  @ApiProperty() @IsString() @Length(64, 64) hash: string;
  @ApiProperty() @IsString() @Length(64, 64) signature: string;
  @ApiProperty() @IsObject() payload: Record<string, any>;
}
export class SyncBatchDto {
  @ApiProperty() @IsUUID() authorizationId: string;
  @ApiProperty({ type: [SyncEventDto] }) @IsArray() @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => SyncEventDto) events: SyncEventDto[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) pendingCount?: number;
}

export class TrackPointDto {
  @ApiProperty() @Matches(CID) clientEventId: string;
  @ApiProperty() @IsNumber() lat: number;
  @ApiProperty() @IsNumber() lng: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() accuracyM?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() speedMps?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() heading?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() altitude?: number;
  @ApiPropertyOptional() @IsOptional() isMocked?: boolean;
  @ApiProperty() @IsDateString() recordedAt: string;
  @ApiPropertyOptional() @IsOptional() @IsString() source?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() batteryLevel?: number;
}
export class TrackBatchDto {
  @ApiProperty() @IsUUID() sessionId: string;
  @ApiProperty({ type: [TrackPointDto] }) @IsArray() @ArrayMaxSize(500) @ValidateNested({ each: true }) @Type(() => TrackPointDto) points: TrackPointDto[];
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(0) pendingSyncCount?: number;
  @ApiPropertyOptional() @IsOptional() @IsString() appState?: string;
}
