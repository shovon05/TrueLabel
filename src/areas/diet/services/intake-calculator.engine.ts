// Feature N1: Food intake log (Pure Domain Engine — Zero DB Dependencies)
import { Injectable } from '@nestjs/common';
import { IntakeLog, IntakeMealSlot } from '../models/intake-log.entity';

export interface NutrientVector {
  caloriesKcal: number | null;
  sugarsG: number | null;
  sodiumMg: number | null;
  saturatedFatG: number | null;
  proteinG: number | null;
  fiberG: number | null;
}

export interface CatalogNutrientFact {
  nutrient: string;
  amountPer100g: number | null | undefined;
  unit?: string | null;
}

export interface NutrientProfileTargets {
  calorieGoal?: number | null;
  maxSugarPerServing?: number | null;
  maxSodiumPerServing?: number | null;
  maxSaturatedFatPerServing?: number | null;
  minProteinPerServing?: number | null;
  minFiberPerServing?: number | null;
}

export interface DailyNutrientSummaryRow {
  key: keyof NutrientVector;
  label: string;
  unit: string;
  totalKnown: number | null; // null if ALL entries are unknown ("unknown", NEVER 0!)
  displayValue: string;
  unknownCount: number;
  knownCount: number;
  hasUnknown: boolean;
  allUnknown: boolean;
  target: number | null;
  targetLabel: string;
  targetDirection: 'max' | 'min' | 'goal';
  percentOfTarget: number | null;
  status: 'unknown' | 'no_target' | 'ok' | 'warning' | 'exceeded' | 'below';
  statusLabel: string;
  barClass: string;
}

export interface DailyIntakeSummary {
  entryCount: number;
  anyUnknown: boolean;
  nutrients: DailyNutrientSummaryRow[];
  byKey: Record<keyof NutrientVector, DailyNutrientSummaryRow>;
}

export interface FormattedIntakeEntry extends IntakeLog {
  mealSlotLabel: string;
  eatenAtFormatted: string;
  eatenTimeFormatted: string;
  eatenDateIso: string;
  caloriesLabel: string;
  sugarsLabel: string;
  sodiumLabel: string;
  saturatedFatLabel: string;
  proteinLabel: string;
  fiberLabel: string;
  hasUnknownNutrient: boolean;
  isCatalog: boolean;
  isManual: boolean;
}

const MEAL_LABELS: Record<IntakeMealSlot, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snack',
};

@Injectable()
export class IntakeCalculatorEngine {
  /**
   * Normalize optional batch code for matching across F07, F08, N1, and N2.
   */
  normalizeBatchCode(code?: string | null): string | null {
    if (!code || !code.trim()) return null;
    return code.trim().toUpperCase();
  }

  /**
   * Strictly parse a YYYY-MM-DD day without JavaScript date rollover.
   */
  parseStrictIsoDay(dateStr?: string | null): Date | null {
    if (!dateStr || typeof dateStr !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (!match) return null;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }

    const utc = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
    if (
      utc.getUTCFullYear() !== year ||
      utc.getUTCMonth() !== month - 1 ||
      utc.getUTCDate() !== day
    ) {
      return null;
    }
    return utc;
  }

  /**
   * Resolve a target day (defaulting to today UTC) into inclusive [start, end] bounds.
   */
  resolveDayBounds(dateStr?: string | null): { dateIso: string; start: Date; end: Date } {
    const parsed = this.parseStrictIsoDay(dateStr);
    const now = new Date();
    const start = parsed || new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0));
    const end = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 23, 59, 59, 999),
    );
    return {
      dateIso: start.toISOString().slice(0, 10),
      start,
      end,
    };
  }

  /**
   * Parse optional eatenAt timestamp string (YYYY-MM-DDTHH:mm or YYYY-MM-DD).
   */
  parseEatenAt(input?: string | null, fallbackDate: Date = new Date()): Date {
    if (!input || !input.trim()) return fallbackDate;
    const trimmed = input.trim();
    const dayOnly = this.parseStrictIsoDay(trimmed);
    if (dayOnly) {
      dayOnly.setUTCHours(12, 0, 0, 0);
      return dayOnly;
    }
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) return fallbackDate;
    return parsed;
  }

  /**
   * Scale catalog per-100g/ml nutrition facts by logged portionGrams.
   * CRITICAL (N1): Missing nutrients return null ("unknown") and are NEVER defaulted to 0.
   */
  scaleCatalogNutrients(
    facts: CatalogNutrientFact[] | null | undefined,
    portionGrams: number,
  ): NutrientVector {
    const factor = Math.max(0, Number(portionGrams) || 0) / 100;
    const result: NutrientVector = {
      caloriesKcal: null,
      sugarsG: null,
      sodiumMg: null,
      saturatedFatG: null,
      proteinG: null,
      fiberG: null,
    };

    if (!Array.isArray(facts) || facts.length === 0 || factor <= 0) {
      return result;
    }

    let saltFallbackMg: number | null = null;

    for (const fact of facts) {
      if (fact.amountPer100g === null || fact.amountPer100g === undefined) continue;
      const val = Number(fact.amountPer100g);
      if (!Number.isFinite(val) || val < 0) continue;

      const name = (fact.nutrient || '').trim().toLowerCase();
      const unit = (fact.unit || '').trim().toLowerCase();

      if (name === 'energy' || name === 'calories' || name === 'kcal') {
        const kcalPer100 = unit === 'kj' ? val / 4.184 : val;
        result.caloriesKcal = this.round1(kcalPer100 * factor);
      } else if (name === 'sugars' || name === 'sugar' || name === 'total sugars') {
        const gPer100 = unit === 'mg' ? val / 1000 : val;
        result.sugarsG = this.round1(gPer100 * factor);
      } else if (name === 'sodium') {
        const mgPer100 = unit === 'g' ? val * 1000 : val;
        result.sodiumMg = this.round1(mgPer100 * factor);
      } else if (name === 'salt') {
        // 1 g salt ~= 400 mg sodium (standard 2.5 salt-to-sodium ratio)
        const mgPer100 = unit === 'mg' ? val * 0.4 : val * 400;
        saltFallbackMg = this.round1(mgPer100 * factor);
      } else if (name === 'saturated fat' || name === 'saturated') {
        const gPer100 = unit === 'mg' ? val / 1000 : val;
        result.saturatedFatG = this.round1(gPer100 * factor);
      } else if (name === 'protein') {
        const gPer100 = unit === 'mg' ? val / 1000 : val;
        result.proteinG = this.round1(gPer100 * factor);
      } else if (name === 'dietary fiber' || name === 'fiber' || name === 'fibre') {
        const gPer100 = unit === 'mg' ? val / 1000 : val;
        result.fiberG = this.round1(gPer100 * factor);
      }
    }

    if (result.sodiumMg === null && saltFallbackMg !== null) {
      result.sodiumMg = saltFallbackMg;
    }

    return result;
  }

  /**
   * Normalize manual entry nutrients: undefined/null/NaN stay null ("unknown"), NEVER coerced to 0.
   */
  normalizeManualNutrients(input: Partial<NutrientVector>): NutrientVector {
    const clean = (v: number | null | undefined): number | null => {
      if (v === null || v === undefined) return null;
      const num = Number(v);
      if (!Number.isFinite(num) || num < 0) return null;
      return this.round1(num);
    };

    return {
      caloriesKcal: clean(input.caloriesKcal),
      sugarsG: clean(input.sugarsG),
      sodiumMg: clean(input.sodiumMg),
      saturatedFatG: clean(input.saturatedFatG),
      proteinG: clean(input.proteinG),
      fiberG: clean(input.fiberG),
    };
  }

  /**
   * Compute daily nutrient totals strictly separating unknown values from zero.
   * Compares known totals against targets from PreferenceProfile.
   */
  computeDailySummary(
    entries: Array<Partial<NutrientVector>>,
    profile?: NutrientProfileTargets | null,
  ): DailyIntakeSummary {
    const specs: Array<{
      key: keyof NutrientVector;
      label: string;
      unit: string;
      target: number | null;
      direction: 'max' | 'min' | 'goal';
    }> = [
      {
        key: 'caloriesKcal',
        label: 'Energy',
        unit: 'kcal',
        target: this.validPositiveTarget(profile?.calorieGoal),
        direction: 'goal',
      },
      {
        key: 'sugarsG',
        label: 'Sugars',
        unit: 'g',
        target: this.validPositiveTarget(profile?.maxSugarPerServing),
        direction: 'max',
      },
      {
        key: 'sodiumMg',
        label: 'Sodium',
        unit: 'mg',
        target: this.validPositiveTarget(profile?.maxSodiumPerServing),
        direction: 'max',
      },
      {
        key: 'saturatedFatG',
        label: 'Saturated fat',
        unit: 'g',
        target: this.validPositiveTarget(profile?.maxSaturatedFatPerServing),
        direction: 'max',
      },
      {
        key: 'proteinG',
        label: 'Protein',
        unit: 'g',
        target: this.validPositiveTarget(profile?.minProteinPerServing),
        direction: 'min',
      },
      {
        key: 'fiberG',
        label: 'Fiber',
        unit: 'g',
        target: this.validPositiveTarget(profile?.minFiberPerServing),
        direction: 'min',
      },
    ];

    const nutrients: DailyNutrientSummaryRow[] = [];
    const byKey = {} as Record<keyof NutrientVector, DailyNutrientSummaryRow>;
    let anyUnknown = false;

    for (const spec of specs) {
      let knownCount = 0;
      let unknownCount = 0;
      let sum = 0;

      for (const entry of entries) {
        const raw = entry[spec.key];
        if (raw === null || raw === undefined || !Number.isFinite(Number(raw))) {
          unknownCount += 1;
        } else {
          knownCount += 1;
          sum += Number(raw);
        }
      }

      if (unknownCount > 0) anyUnknown = true;
      const allUnknown = entries.length > 0 && knownCount === 0;
      const totalKnown = knownCount > 0 ? this.round1(sum) : null;

      let displayValue = '—';
      if (entries.length === 0) {
        displayValue = 'No entries';
      } else if (allUnknown) {
        displayValue = 'unknown';
      } else if (unknownCount > 0) {
        displayValue = `${totalKnown} ${spec.unit} (+${unknownCount} unknown)`;
      } else {
        displayValue = `${totalKnown} ${spec.unit}`;
      }

      let percentOfTarget: number | null = null;
      if (totalKnown !== null && spec.target !== null && spec.target > 0) {
        percentOfTarget = Math.min(100, Math.round((totalKnown / spec.target) * 100));
      }

      let status: DailyNutrientSummaryRow['status'] = 'unknown';
      let statusLabel = 'Unknown';
      let barClass = 'bg-slate-300 dark:bg-slate-700';

      if (entries.length === 0) {
        status = 'no_target';
        statusLabel = spec.target ? `Target ${spec.target} ${spec.unit}` : 'No target set';
      } else if (allUnknown) {
        status = 'unknown';
        statusLabel = 'Not counted as zero';
      } else if (spec.target === null) {
        status = 'no_target';
        statusLabel = 'No target set';
        barClass = 'bg-slate-500 dark:bg-slate-400';
      } else if (spec.direction === 'max' || spec.direction === 'goal') {
        if (totalKnown! > spec.target) {
          status = 'exceeded';
          statusLabel = `Over target (${totalKnown} > ${spec.target} ${spec.unit})`;
          barClass = 'bg-rose-700 dark:bg-rose-500';
        } else if (totalKnown! >= spec.target * 0.85) {
          status = 'warning';
          statusLabel = `Near limit (${Math.round((totalKnown! / spec.target) * 100)}%)`;
          barClass = 'bg-amber-600 dark:bg-amber-500';
        } else {
          status = 'ok';
          statusLabel = `Within target`;
          barClass = 'bg-emerald-700 dark:bg-emerald-500';
        }
      } else {
        if (totalKnown! >= spec.target) {
          status = 'ok';
          statusLabel = 'Goal met';
          barClass = 'bg-emerald-700 dark:bg-emerald-500';
        } else {
          status = 'below';
          statusLabel = `${this.round1(spec.target - totalKnown!)} ${spec.unit} left`;
          barClass = 'bg-blue-700 dark:bg-blue-500';
        }
      }

      const row: DailyNutrientSummaryRow = {
        key: spec.key,
        label: spec.label,
        unit: spec.unit,
        totalKnown,
        displayValue,
        unknownCount,
        knownCount,
        hasUnknown: unknownCount > 0,
        allUnknown,
        target: spec.target,
        targetLabel: spec.target !== null ? `${spec.target} ${spec.unit}` : 'Not set',
        targetDirection: spec.direction,
        percentOfTarget,
        status,
        statusLabel,
        barClass,
      };
      nutrients.push(row);
      byKey[spec.key] = row;
    }

    return {
      entryCount: entries.length,
      anyUnknown,
      nutrients,
      byKey,
    };
  }

  /**
   * Format an IntakeLog row for pure Handlebars rendering.
   */
  formatEntryForView(entry: IntakeLog): FormattedIntakeEntry {
    const d = new Date(entry.eatenAt);
    const valid = !Number.isNaN(d.getTime());
    const fmt = (val: number | null | undefined, unit: string) =>
      val === null || val === undefined ? 'unknown' : `${this.round1(Number(val))} ${unit}`;

    const hasUnknownNutrient =
      entry.caloriesKcal === null ||
      entry.sugarsG === null ||
      entry.sodiumMg === null ||
      entry.saturatedFatG === null ||
      entry.proteinG === null ||
      entry.fiberG === null;

    return {
      ...entry,
      mealSlotLabel: MEAL_LABELS[entry.mealSlot] || entry.mealSlot,
      eatenAtFormatted: valid ? d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC' : 'Unknown time',
      eatenTimeFormatted: valid ? d.toISOString().slice(11, 16) : '--:--',
      eatenDateIso: valid ? d.toISOString().slice(0, 10) : '',
      caloriesLabel: fmt(entry.caloriesKcal, 'kcal'),
      sugarsLabel: fmt(entry.sugarsG, 'g'),
      sodiumLabel: fmt(entry.sodiumMg, 'mg'),
      saturatedFatLabel: fmt(entry.saturatedFatG, 'g'),
      proteinLabel: fmt(entry.proteinG, 'g'),
      fiberLabel: fmt(entry.fiberG, 'g'),
      hasUnknownNutrient,
      isCatalog: entry.entryType === 'catalog',
      isManual: entry.entryType === 'manual',
    };
  }

  private validPositiveTarget(val?: number | null): number | null {
    if (val === null || val === undefined) return null;
    const num = Number(val);
    return Number.isFinite(num) && num > 0 ? this.round1(num) : null;
  }

  private round1(val: number): number {
    return Math.round(val * 10) / 10;
  }
}
