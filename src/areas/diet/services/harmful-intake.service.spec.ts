// Feature N2: Harmful-intake detection (HarmfulIntakeService Unit Tests)
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { HarmfulIntakeService } from './harmful-intake.service';
import { HarmfulIntakeEngine } from './harmful-intake.engine';
import { IntakeCalculatorEngine } from './intake-calculator.engine';

describe('HarmfulIntakeService (Feature N2 Unit Tests)', () => {
  let service: HarmfulIntakeService;
  let harmfulAlertRepo: any;
  let intakeRepo: any;
  let ingredientRepo: any;
  let batchRepo: any;
  let foodAlertRepo: any;
  let profileRepo: any;
  let notificationRepo: any;

  beforeEach(() => {
    harmfulAlertRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      find: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (entity) => ({ id: entity.id || 99, ...entity })),
    };
    intakeRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    ingredientRepo = {
      find: jest.fn().mockResolvedValue([{ id: 1, name: 'Milk Powder', isAllergen: true, allergenType: 'Milk' }]),
    };
    batchRepo = {
      findOne: jest.fn().mockResolvedValue(null),
    };
    foodAlertRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    profileRepo = {
      findOne: jest.fn().mockResolvedValue({ userId: 5, allergies: ['Milk'], maxSugarPerServing: 20 }),
    };
    notificationRepo = {
      create: jest.fn((data) => ({ ...data })),
      save: jest.fn(async (n) => n),
    };

    service = new HarmfulIntakeService(
      harmfulAlertRepo,
      intakeRepo,
      new HarmfulIntakeEngine(),
      new IntakeCalculatorEngine(),
      ingredientRepo,
      batchRepo,
      foodAlertRepo,
      profileRepo,
      notificationRepo,
    );
  });

  it('retroactively scans past intake logs when F08 issues a recall and notifies affected users', async () => {
    intakeRepo.find.mockResolvedValue([
      {
        id: 11,
        userId: 5,
        productId: 20,
        foodName: 'Silk Almond Milk',
        batchCode: 'SLK-2026-10R',
        eatenAt: new Date('2026-10-02T09:00:00.000Z'),
      },
      {
        id: 12,
        userId: 6,
        productId: 20,
        foodName: 'Silk Almond Milk',
        batchCode: 'SAFE-LOT',
        eatenAt: new Date('2026-10-02T09:00:00.000Z'),
      },
    ]);

    const created = await service.handleRecallChanged({
      alertId: 1,
      referenceCode: 'RCL-20261120-SLK1',
      productId: 20,
      batchCode: 'SLK-2026-10R',
      alertType: 'recall',
      severity: 'critical',
      status: 'open',
      action: 'issued',
      reason: 'Undeclared milk cross-contact',
    });

    expect(created).toBe(1);
    expect(harmfulAlertRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 5,
        intakeLogId: 11,
        triggerType: 'recall_alert',
        showMedicalHelp: true,
      }),
    );
    expect(notificationRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 5,
        type: 'recall_alert',
        linkUrl: '/diet/alerts',
      }),
    );
  });

  it('evaluates allergen conflict on intake log write and skips duplicate sourceRef', async () => {
    const entry: any = {
      id: 10,
      userId: 5,
      productId: 20,
      foodName: 'Creamy Biscuit',
      batchCode: null,
      eatenAt: new Date('2027-01-01T10:00:00.000Z'),
      sugarsG: 25,
    };
    intakeRepo.find.mockResolvedValue([entry]);

    const created = await service.evaluateEntryOnWrite(entry, 5);
    expect(created.length).toBeGreaterThanOrEqual(2); // allergen + sugar threshold
    expect(created.some((a) => a.triggerType === 'allergen_conflict' && a.showMedicalHelp)).toBe(true);
    expect(created.some((a) => a.triggerType === 'nutrient_threshold')).toBe(true);

    // Duplicate run skips existing alerts
    harmfulAlertRepo.findOne.mockResolvedValue({ id: 99 });
    const dup = await service.evaluateEntryOnWrite(entry, 5);
    expect(dup).toHaveLength(0);
  });

  it('enforces owner-only acknowledgement and NotFoundException', async () => {
    harmfulAlertRepo.findOne.mockResolvedValueOnce(null);
    await expect(service.acknowledgeAlert(5, 999)).rejects.toThrow(NotFoundException);

    harmfulAlertRepo.findOne.mockResolvedValueOnce({ id: 1, userId: 99, isAcknowledged: false });
    await expect(service.acknowledgeAlert(5, 1)).rejects.toThrow(ForbiddenException);

    harmfulAlertRepo.findOne.mockResolvedValueOnce({
      id: 1,
      userId: 5,
      triggerType: 'allergen_conflict',
      severity: 'critical',
      isAcknowledged: false,
      createdAt: new Date(),
    });
    const ack = await service.acknowledgeAlert(5, 1);
    expect(ack.isAcknowledged).toBe(true);
    expect(ack.acknowledgedAt).not.toBeNull();
  });
});
