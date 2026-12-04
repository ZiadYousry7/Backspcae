import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class PageQuery {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @ApiPropertyOptional({ default: 25 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(500) pageSize = 25;
  @ApiPropertyOptional() @IsOptional() @IsString() search?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() sortBy?: string;
  @ApiPropertyOptional({ enum: ['ASC', 'DESC'] }) @IsOptional() @IsIn(['ASC', 'DESC', 'asc', 'desc']) sortDir?: string;
}

export interface Paged<T> { items: T[]; total: number; page: number; pageSize: number; }

export function paged<T>(items: T[], total: number, q: PageQuery): Paged<T> {
  return { items, total, page: q.page, pageSize: q.pageSize };
}

/** Whitelisted sort helper to avoid SQL injection through sortBy. */
export function sortClause(q: PageQuery, allowed: Record<string, string>, fallback: string): [string, 'ASC' | 'DESC'] {
  const col = (q.sortBy && allowed[q.sortBy]) || fallback;
  return [col, (q.sortDir ?? 'DESC').toUpperCase() === 'ASC' ? 'ASC' : 'DESC'];
}
