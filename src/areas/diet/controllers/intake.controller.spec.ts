// Features N1 & N2: IntakeController Unit Tests
import { IntakeController } from './intake.controller';
import { IntakeService } from '../services/intake.service';
import { HarmfulIntakeService } from '../services/harmful-intake.service';

describe('IntakeController (Features N1 & N2 Unit Tests)', () => {
  let controller: IntakeController;
  let intakeService: jest.Mocked<IntakeService>;
  let harmfulIntakeService: jest.Mocked<HarmfulIntakeService>;

  const makeRes = () => {
    const res: any = {};
    res.redirect = jest.fn().mockReturnValue(res);
    return res;
  };

  beforeEach(() => {
    intakeService = {
      getDailyDashboard: jest.fn().mockResolvedValue({
        dateIso: '2027-01-01',
        entries: [],
        total: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
        dailySummary: { entryCount: 0, anyUnknown: false, nutrients: [], byKey: {} },
        alertsPreview: { activeCount: 1, criticalCount: 1, topAlerts: [] },
        selectableProducts: [],
        hasProfileTargets: false,
      }),
      createEntry: jest.fn(),
      getEntryForOwner: jest.fn(),
      updateEntry: jest.fn(),
      deleteEntry: jest.fn(),
    } as any;

    harmfulIntakeService = {
      getUserAlertsPaginated: jest.fn().mockResolvedValue({
        items: [],
        total: 1,
        activeCount: 1,
        criticalActiveCount: 1,
        acknowledgedCount: 0,
        page: 1,
        limit: 10,
        totalPages: 1,
        hasNextPage: false,
        hasPrevPage: false,
      }),
      acknowledgeAlert: jest.fn().mockResolvedValue({ isAcknowledged: true }),
    } as any;

    controller = new IntakeController(intakeService, harmfulIntakeService);
  });

  it('renders intake dashboard and redirects with alert count on creation', async () => {
    const req: any = { session: { user: { id: 5, role: 'consumer' } } };
    const vm = await controller.getIntakePage({}, req, '12');
    expect(vm.activeNav).toBe('intake');
    expect(vm.prefillProductId).toBe(12);

    const res = makeRes();
    intakeService.createEntry.mockResolvedValue({
      entry: { foodName: 'Milk', portionGrams: 200, eatenDateIso: '2027-01-01' } as any,
      alertsTriggered: 2,
    });
    await controller.handleCreateEntry(
      { entryType: 'catalog', productId: 12, mealSlot: 'snack', portionGrams: 200 },
      req,
      res,
    );
    expect(res.redirect).toHaveBeenCalledWith(expect.stringContaining('2%20harmful-intake%20alerts'));
  });

  it('renders N2 alerts inbox and acknowledges an alert', async () => {
    const req: any = { session: { user: { id: 5, role: 'consumer' } } };
    const vm = await controller.getAlertsPage({ status: 'active' }, req);
    expect(vm.activeNav).toBe('intake-alerts');
    expect(vm.activeCount).toBe(1);

    const res = makeRes();
    await controller.handleAcknowledgeAlert(7, req, res);
    expect(harmfulIntakeService.acknowledgeAlert).toHaveBeenCalledWith(5, 7);
    expect(res.redirect).toHaveBeenCalledWith('/diet/alerts?success=Alert%20acknowledged.');
  });
});
