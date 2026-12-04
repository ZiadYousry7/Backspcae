import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsNumber, IsOptional, IsString, Length, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';

export class DeviceInfoDto {
  @ApiProperty() @IsString() @Length(8, 128) deviceUid: string;
  @ApiProperty({ enum: ['android', 'ios'] }) @IsIn(['android', 'ios']) platform: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) model?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) osVersion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) appVersion?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(4096) pushToken?: string;
}

export class LocationDto {
  @ApiProperty() @IsNumber() @Min(-90) @Max(90) lat: number;
  @ApiProperty() @IsNumber() @Min(-180) @Max(180) lng: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0) accuracyM?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isMocked?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsDateString() recordedAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() speedMps?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() heading?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() altitude?: number;
}

export class SignalsDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isRooted?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isEmulator?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() developerMode?: boolean;
  @ApiPropertyOptional({ description: 'Play Integrity / App Attest token' }) @IsOptional() @IsString() @MaxLength(8192) integrityToken?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() deviceTime?: string;
}

export class LoginDto {
  @ApiProperty() @IsString() @Length(2, 60) username: string;
  @ApiProperty() @IsString() @Length(1, 200) password: string;
  @ApiProperty({ enum: ['WEB', 'MOBILE'] }) @IsIn(['WEB', 'MOBILE']) client: 'WEB' | 'MOBILE';
  @ApiPropertyOptional({ type: DeviceInfoDto }) @IsOptional() @ValidateNested() @Type(() => DeviceInfoDto) device?: DeviceInfoDto;
  @ApiPropertyOptional({ type: LocationDto }) @IsOptional() @ValidateNested() @Type(() => LocationDto) location?: LocationDto;
  @ApiPropertyOptional({ type: SignalsDto }) @IsOptional() @ValidateNested() @Type(() => SignalsDto) signals?: SignalsDto;
}

export class RefreshDto {
  @ApiProperty() @IsString() @Length(20, 200) refreshToken: string;
}

export class ChangePasswordDto {
  @ApiProperty() @IsString() currentPassword: string;
  @ApiProperty() @IsString() @MinLength(10) @MaxLength(128) newPassword: string;
}
