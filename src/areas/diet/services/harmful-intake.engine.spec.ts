// Feature N2: Harmful-intake detection (HarmfulIntakeEngine Unit Tests)
import { HarmfulIntakeEngine } from './harmful-intake.engine';
import { IntakeCalculatorEngine } from './intake-calculator.engine';
import { IntakeLog } from '../models/intake-log.entity';

describe('HarmfulIntakeEngine (Feature N2 Unit Tests)', () => {
  let engine: HarmfulIntakeEngine;
  let calc: IntakeCalculatorEngine;

  const baseEntry: IntakeLog = {
    id: 10,
    userId: 5,
    productId: 20,
    entryType: 'catalog',
    foodName: 'Peanut Butter Cookies',
    brand: 'TestBrand',
    batchCode: 'PB-2026-01',
    mealSlot: 'snack',
    portionGrams: 100,
    eatenAt: new Date('2026-10-03T12:00:00.000Z'),
    caloriesKcal: 450,
    sugarsG: 30,
    sodiumMg: 400,
    saturatedFatG: 8,
    proteinG: 6,
    fiberG: 2,
    notes: null,
    createdAt: new Date('2026-10-03T12:00:00.000Z'),
    updatedAt: new Date('2026-10-03T12:00:00.000Z'),
  };

  beforeEach(() => {
    engine = new HarmfulIntakeEngine();
    calc = new IntakeCalculatorEngine();
  });

  it('flags declared allergen conflicts as critical with showMedicalHelp = true', () => {
    const hits = engine.evaluateAllergenConflicts(
      baseEntry,
      [
        { name: 'Roasted Peanuts', isAllergen: true, allergenType: 'Peanut' },
        { name: 'Wheat Flour', isAllergen: true, allergenType: 'Gluten' },
      ],
      ['Peanut', 'Milk'],
    );

    expect(hits).toHaveLength(1);
    expect(hits[0].triggerType).toBe('allergen_conflict');
    expect(hits[0].severity).toBe('critical');
    expect(hits[0].showMedicalHelp).toBe(true);
    expect(hits[0].triggerRule).toContain('Peanut');
    expect(hits[0].reason).toContain('seek medical help');
  });

  it('matches F08 recalls by product + batchCode or affected date window and sets medical help', () => {
    const batchMatch = engine.evaluateRecallMatch(baseEntry, {
      referenceCode: 'RCL-20261005-AA11',
      productId: 20,
      batchCode: 'pb-2026-01',
      alertType: 'recall',
      severity: 'critical',
      reason: 'Possible salmonella contamination',
    });
    expect(batchMatch).not.toBeNull();
    expect(batchMatch?.showMedicalHelp).toBe(true);
    expect(batchMatch?.triggerRule).toContain('RCL-20261005-AA11');

    const wrongBatch = engine.evaluateRecallMatch(baseEntry, {
      referenceCode: 'RCL-20261005-BB22',
      productId: 20,
      batchCode: 'OTHER-LOT',
      alertType: 'recall',
      severity: 'critical',
      reason: 'Other lot only',
    });
    expect(wrongBatch).toBeNull();

    const dateMatch = engine.evaluateRecallMatch(baseEntry, {
      referenceCode: 'ADV-20261005-CC33',
      productId: 20,
      alertType: 'advisory',
      severity: 'info',
      reason: 'Packaging seal check',
      affectedStartDate: '2026-10-01',
      affectedEndDate: '2026-10-05',
    });
    expect(dateMatch).not.toBeNull();
    expect(dateMatch?.showMedicalHelp).toBe(false);
  });

  it('detects F07 recalled, suspicious, and expired batches', () => {
    const recalled = engine.evaluateBatchHazard(baseEntry, {
      batchCode: 'PB-2026-01',
      flaggedStatus: 'recalled',
      flagReason: 'Contamination',
    });
    expect(recalled?.severity).toBe('critical');
    expect(recalled?.showMedicalHelp).toBe(true);

    const expired = engine.evaluateBatchHazard(baseEntry, {
      batchCode: 'PB-2026-01',
      flaggedStatus: 'active',
      expiryDate: '2026-09-30',
    });
    expect(expired?.severity).toBe('warning');
    expect(expired?.triggerRule).toContain('Expired Batch');
    expect(expired?.showMedicalHelp).toBe(false);
  });

  it('flags daily nutrient threshold exceedance without treating unknown as zero', () => {
    const daily = calc.computeDailySummary(
      [{ caloriesKcal: 450, sugarsG: 32, sodiumMg: null }],
      { maxSugarPerServing: 25, maxSodiumPerServing: 1000 },
    );
    const hits = engine.evaluateDailyNutrientThresholds(daily, baseEntry, '2026-10-03');

    expect(hits).toHaveLength(1);
    expect(hits[0].triggerType).toBe('nutrient_threshold');
    expect(hits[0].triggerRule).toContain('Sugars');
    expect(hits[0].showMedicalHelp).toBe(false);
  });
});
