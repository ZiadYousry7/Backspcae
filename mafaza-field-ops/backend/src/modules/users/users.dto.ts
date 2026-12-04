import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PageQuery } from '../../common/pagination';

export class CreateUserDto {
  @ApiProperty() @IsString() @Length(1, 40) employeeId: string;
  @ApiProperty() @IsString() @Length(3, 60) username: string;
  @ApiProperty() @IsString() @Length(2, 150) fullNameAr: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) fullNameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiProperty({ enum: ['COORDINATOR', 'SUPERVISOR', 'ADMIN'] }) @IsIn(['COORDINATOR', 'SUPERVISOR', 'ADMIN']) userType: 'COORDINATOR' | 'SUPERVISOR' | 'ADMIN';
  @ApiPropertyOptional({ description: 'Initial password; generated when omitted' }) @IsOptional() @IsString() @Length(10, 128) password?: string;
  @ApiPropertyOptional({ type: [String], description: 'Role codes; defaults from userType' }) @IsOptional() @IsArray() @IsString({ each: true }) roles?: string[];
  @ApiPropertyOptional() @IsOptional() @IsUUID() supervisorId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ar', 'en']) preferredLanguage?: string;
}

export class UpdateUserDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(2, 150) fullNameAr?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(150) fullNameEn?: string;
  @ApiPropertyOptional() @IsOptional() @IsEmail() email?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supervisorId?: string | null;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @IsString({ each: true }) roles?: string[];
  @ApiPropertyOptional() @IsOptional() @IsIn(['ar', 'en']) preferredLanguage?: string;
}

export class AssignAreaDto {
  @ApiProperty() @IsUUID() areaId: string;
  @ApiPropertyOptional({ enum: ['COORDINATOR', 'SUPERVISOR'] }) @IsOptional() @IsIn(['COORDINATOR', 'SUPERVISOR']) role?: 'COORDINATOR' | 'SUPERVISOR';
  @ApiPropertyOptional({ description: 'Keep existing assignments (supervisors may cover several areas)' }) @IsOptional() additive?: boolean;
}

export class ResetPasswordDto {
  @ApiPropertyOptional({ description: 'New password; generated when omitted' }) @IsOptional() @IsString() @Length(10, 128) password?: string;
}

export class ReasonDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

export class UserQuery extends PageQuery {
  @ApiPropertyOptional() @IsOptional() @IsIn(['COORDINATOR', 'SUPERVISOR', 'ADMIN']) userType?: string;
  @ApiPropertyOptional() @IsOptional() @IsIn(['ACTIVE', 'DISABLED', 'LOCKED']) status?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() areaId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() supervisorId?: string;
}
