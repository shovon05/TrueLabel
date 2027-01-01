// Features N1 & N2: Food intake log & harmful-intake detection DTOs
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { IntakeEntryType, IntakeMealSlot } from '../intake-log.entity';
import { HarmfulTriggerType } from '../harmful-intake-alert.entity';

export const VALID_ENTRY_TYPES: IntakeEntryType[] = ['catalog', 'manual'];
export const VALID_MEAL_SLOTS: IntakeMealSlot[] = ['breakfast', 'lunch', 'dinner', 'snack'];
export const VALID_TRIGGER_TYPES: HarmfulTriggerType[] = [
  'allergen_conflict',
  'recall_alert',
  'batch_hazard',
  'nutrient_threshold',
];

const parseOptionalNumber = ({ value }: { value: unknown }) => {
  if (value === '' || value === null || value === undefined) return undefined;
  const num = Number(value);
  return Number.isFinite(num) ? num : value;
};

const parseOptionalTrim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || undefined : value;

export class CreateIntakeLogDto {
  @IsNotEmpty()
  @IsIn(VALID_ENTRY_TYPES, { message: 'Entry type must be catalog or manual' })
  entryType: IntakeEntryType;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @Type(() => Number)
  @IsInt({ message: 'Select a valid catalog food product' })
  @Min(1)
  productId?: number;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(200)
  foodName?: string;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(150)
  brand?: string;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(80)
  batchCode?: string;

  @IsNotEmpty()
  @IsIn(VALID_MEAL_SLOTS, { message: 'Meal slot must be breakfast, lunch, dinner, or snack' })
  mealSlot: IntakeMealSlot;

  @Type(() => Number)
  @IsNumber({}, { message: 'Portion size must be a valid number' })
  @Min(1, { message: 'Portion must be at least 1 g/ml' })
  @Max(5000, { message: 'Portion must be 5000 g/ml or less' })
  portionGrams: number;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(40)
  eatenAt?: string;

  // Optional manual nutrient fields (empty stays null / "unknown", NEVER coerced to 0)
  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Calories must be a valid number' })
  @Min(0)
  @Max(10000)
  caloriesKcal?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Sugars must be a valid number' })
  @Min(0)
  @Max(1000)
  sugarsG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Sodium must be a valid number' })
  @Min(0)
  @Max(20000)
  sodiumMg?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Saturated fat must be a valid number' })
  @Min(0)
  @Max(500)
  saturatedFatG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Protein must be a valid number' })
  @Min(0)
  @Max(500)
  proteinG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber({}, { message: 'Fiber must be a valid number' })
  @Min(0)
  @Max(300)
  fiberG?: number;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpdateIntakeLogDto {
  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(200)
  foodName?: string;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(150)
  brand?: string;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(80)
  batchCode?: string;

  @IsNotEmpty()
  @IsIn(VALID_MEAL_SLOTS, { message: 'Meal slot must be breakfast, lunch, dinner, or snack' })
  mealSlot: IntakeMealSlot;

  @Type(() => Number)
  @IsNumber({}, { message: 'Portion size must be a valid number' })
  @Min(1, { message: 'Portion must be at least 1 g/ml' })
  @Max(5000, { message: 'Portion must be 5000 g/ml or less' })
  portionGrams: number;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(40)
  eatenAt?: string;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(10000)
  caloriesKcal?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(1000)
  sugarsG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(20000)
  sodiumMg?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(500)
  saturatedFatG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(500)
  proteinG?: number;

  @IsOptional()
  @Transform(parseOptionalNumber)
  @IsNumber()
  @Min(0)
  @Max(300)
  fiberG?: number;

  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class QueryIntakeLogsDto {
  @IsOptional()
  @Transform(parseOptionalTrim)
  @IsString()
  @MaxLength(20)
  date?: string;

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

export class QueryHarmfulAlertsDto {
  @IsOptional()
  @IsIn(['all', 'active', 'acknowledged'])
  status?: 'all' | 'active' | 'acknowledged';

  @IsOptional()
  @IsIn(['all', ...VALID_TRIGGER_TYPES])
  triggerType?: 'all' | HarmfulTriggerType;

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
