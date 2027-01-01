// Feature F10: Food safety analytics dashboard
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { Transform, Type } from 'class-transformer';

export type AnalyticsTab = 'foods' | 'ingredients' | 'recalls';
export const VALID_ANALYTICS_TABS: AnalyticsTab[] = ['foods', 'ingredients', 'recalls'];

export class QueryAnalyticsDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  startDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  endDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() || undefined : value))
  category?: string;

  @IsOptional()
  @IsIn(['foods', 'ingredients', 'recalls'])
  tab?: AnalyticsTab;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
