// Feature N1: Food intake log (IntakeService Unit Tests)
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { IntakeService } from './intake.service';
import { IntakeCalculatorEngine } from './intake-calculator.engine';

describe('IntakeService (Feature N1 Unit Tests)', () => {
  let service: IntakeService;
  let intakeRepo: any;
  let productRepo: any;
  let nutritionRepo: any;
  let profileRepo: any;
  let harmfulIntakeService: any;

  beforeEach(() => {
    intakeRepo = {
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (entity) => ({ id: entity.id || 10, ...entity })),
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      findAndCount: jest.fn().mockResolvedValue([[], 0]),
      remove: jest.fn().mockResolvedValue(undefined),
    };
    productRepo = {
      findOne: jest.fn().mockResolvedValue({ id: 1, name: 'Oat Drink', brand: 'Oatly' }),
      find: jest.fn().mockResolvedValue([]),
    };
    nutritionRepo = {
      find: jest.fn().mockResolvedValue([
        { nutrient: 'Energy', amountPer100g: 60, unit: 'kcal' },
        { nutrient: 'Sugars', amountPer100g: 4, unit: 'g' },
      ]),
    };
    profileRepo = {
      findOne: jest.fn().mockResolvedValue({ calorieGoal: 2000 }),
    };
    harmfulIntakeService = {
      evaluateEntryOnWrite: jest.fn().mockResolvedValue([]),
      getActivePreviewForUser: jest.fn().mockResolvedValue({
        activeCount: 0,
        criticalCount: 0,
        topAlerts: [],
      }),
    };

    service = new IntakeService(
      intakeRepo,
      productRepo,
      new IntakeCalculatorEngine(),
      harmfulIntakeService,
      nutritionRepo,
      profileRepo,
    );
  });

  it('scales catalog nutrients, preserves unknown fields as null, and triggers N2 scan', async () => {
    const res = await service.createEntry(5, {
      entryType: 'catalog',
      productId: 1,
      mealSlot: 'breakfast',
      portionGrams: 250,
      batchCode: ' oat-01 ',
      eatenAt: '2027-01-01',
    });

    expect(res.entry.caloriesKcal).toBe(150);
    expect(res.entry.sugarsG).toBe(10);
    expect(res.entry.sodiumMg).toBeNull();
    expect(res.entry.batchCode).toBe('OAT-01');
    expect(harmfulIntakeService.evaluateEntryOnWrite).toHaveBeenCalledTimes(1);
  });

  it('rejects manual entries without foodName and catalog entries without productId', async () => {
    await expect(
      service.createEntry(5, {
        entryType: 'manual',
        mealSlot: 'lunch',
        portionGrams: 100,
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.createEntry(5, {
        entryType: 'catalog',
        mealSlot: 'lunch',
        portionGrams: 100,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('enforces owner-only privacy on view, edit, and delete', async () => {
    intakeRepo.findOne.mockResolvedValue({ id: 10, userId: 99 });

    await expect(service.getEntryForOwner(5, 10)).rejects.toThrow(ForbiddenException);
    await expect(
      service.updateEntry(5, 10, { mealSlot: 'dinner', portionGrams: 200 }),
    ).rejects.toThrow(ForbiddenException);
    await expect(service.deleteEntry(5, 10)).rejects.toThrow(ForbiddenException);

    intakeRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.getEntryForOwner(5, 999)).rejects.toThrow(NotFoundException);
  });
});
