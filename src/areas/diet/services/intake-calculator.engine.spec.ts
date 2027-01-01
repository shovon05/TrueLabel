// Feature N1: Food intake log (IntakeCalculatorEngine Unit Tests)
import { IntakeCalculatorEngine } from './intake-calculator.engine';

describe('IntakeCalculatorEngine (Feature N1 Unit Tests)', () => {
  let engine: IntakeCalculatorEngine;

  beforeEach(() => {
    engine = new IntakeCalculatorEngine();
  });

  describe('scaleCatalogNutrients', () => {
    it('scales per-100g facts by portionGrams, converts salt->sodium mg & kJ->kcal, and keeps missing values null', () => {
      const scaled = engine.scaleCatalogNutrients(
        [
          { nutrient: 'Energy', amountPer100g: 418.4, unit: 'kJ' }, // 100 kcal / 100g -> 250 kcal for 250g
          { nutrient: 'Sugars', amountPer100g: 4, unit: 'g' }, // 10 g for 250g
          { nutrient: 'Salt', amountPer100g: 0.5, unit: 'g' }, // 200 mg sodium / 100g -> 500 mg for 250g
          // Intentionally omit Saturated Fat, Protein, Fiber -> MUST stay null ("unknown")!
        ],
        250,
      );

      expect(scaled.caloriesKcal).toBe(250);
      expect(scaled.sugarsG).toBe(10);
      expect(scaled.sodiumMg).toBe(500);
      expect(scaled.saturatedFatG).toBeNull();
      expect(scaled.proteinG).toBeNull();
      expect(scaled.fiberG).toBeNull();
    });
  });

  describe('normalizeManualNutrients', () => {
    it('preserves blank/undefined/NaN values as null and keeps valid explicit zero', () => {
      const normalized = engine.normalizeManualNutrients({
        caloriesKcal: 0,
        sugarsG: undefined,
        sodiumMg: null,
        saturatedFatG: Number.NaN,
        proteinG: 12.34,
        fiberG: -2,
      });

      expect(normalized.caloriesKcal).toBe(0);
      expect(normalized.sugarsG).toBeNull();
      expect(normalized.sodiumMg).toBeNull();
      expect(normalized.saturatedFatG).toBeNull();
      expect(normalized.proteinG).toBe(12.3);
      expect(normalized.fiberG).toBeNull();
    });
  });

  describe('computeDailySummary', () => {
    it('never counts unknown values as zero and clearly labels partial & all-unknown totals', () => {
      const summary = engine.computeDailySummary(
        [
          { caloriesKcal: 300, sugarsG: 18, sodiumMg: null, saturatedFatG: 5, proteinG: 10, fiberG: null },
          { caloriesKcal: 200, sugarsG: null, sodiumMg: null, saturatedFatG: 4, proteinG: 12, fiberG: null },
        ],
        {
          calorieGoal: 2000,
          maxSugarPerServing: 15,
          maxSodiumPerServing: 1500,
          minProteinPerServing: 20,
        },
      );

      expect(summary.anyUnknown).toBe(true);
      // All unknown -> display "unknown", totalKnown null (NOT 0!)
      expect(summary.byKey.sodiumMg.totalKnown).toBeNull();
      expect(summary.byKey.sodiumMg.displayValue).toBe('unknown');
      expect(summary.byKey.sodiumMg.allUnknown).toBe(true);
      expect(summary.byKey.sodiumMg.status).toBe('unknown');

      // Partial unknown -> sums known and notes unknown count
      expect(summary.byKey.sugarsG.totalKnown).toBe(18);
      expect(summary.byKey.sugarsG.displayValue).toBe('18 g (+1 unknown)');
      expect(summary.byKey.sugarsG.status).toBe('exceeded');

      // All known within target / goal met
      expect(summary.byKey.caloriesKcal.displayValue).toBe('500 kcal');
      expect(summary.byKey.caloriesKcal.status).toBe('ok');
      expect(summary.byKey.proteinG.status).toBe('ok');
    });
  });

  describe('parseStrictIsoDay & resolveDayBounds', () => {
    it('rejects impossible calendar dates and returns inclusive UTC bounds', () => {
      expect(engine.parseStrictIsoDay('2026-02-30')).toBeNull();
      const day = engine.resolveDayBounds('2027-01-01');
      expect(day.dateIso).toBe('2027-01-01');
      expect(day.start.toISOString()).toBe('2027-01-01T00:00:00.000Z');
      expect(day.end.toISOString()).toBe('2027-01-01T23:59:59.999Z');
    });
  });
});
