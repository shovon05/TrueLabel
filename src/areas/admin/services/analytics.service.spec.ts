// Feature F10: Food safety analytics dashboard (AnalyticsService Unit Tests)
import { AnalyticsService } from './analytics.service';
import { AnalyticsEngine } from './analytics.engine';

describe('AnalyticsService (Feature F10 Unit Tests)', () => {
  let service: AnalyticsService;
  let reportRepo: any;
  let productRepo: any;
  let ingredientRepo: any;
  let alertRepo: any;
  let batchRepo: any;
  let documentRepo: any;
  let notificationRepo: any;
  let cache: any;

  const sampleProducts = [
    { id: 1, name: 'Almond Milk', brand: 'Silk', category: 'Dairy', status: 'active', qualityScore: 72 },
    { id: 2, name: 'Cola Classic', brand: 'Coca-Cola', category: 'Beverages', status: 'active', qualityScore: 45 },
  ];

  const sampleReports = [
    {
      id: 1,
      productId: 1,
      category: 'spoiled',
      status: 'pending',
      createdAt: new Date('2026-11-10T10:00:00.000Z'),
    },
    {
      id: 2,
      productId: 2,
      category: 'mislabelled',
      status: 'resolved',
      createdAt: new Date('2026-12-01T10:00:00.000Z'),
      updatedAt: new Date('2026-12-01T14:00:00.000Z'),
    },
  ];

  const sampleAlerts = [
    {
      id: 1,
      referenceCode: 'RCL-1',
      productId: 1,
      productName: 'Almond Milk',
      alertType: 'recall',
      severity: 'critical',
      status: 'open',
      title: 'Cross-contact recall',
      issuedAt: new Date('2026-11-20T09:00:00.000Z'),
      watchersNotifiedCount: 4,
    },
  ];

  beforeEach(() => {
    productRepo = { find: jest.fn().mockResolvedValue(sampleProducts) };
    reportRepo = { find: jest.fn().mockResolvedValue(sampleReports) };
    alertRepo = { find: jest.fn().mockResolvedValue(sampleAlerts) };
    batchRepo = {
      find: jest.fn().mockResolvedValue([
        {
          id: 1,
          batchCode: 'B-99',
          productId: 2,
          productName: 'Cola Classic',
          flaggedStatus: 'suspicious',
          flaggedAt: new Date('2026-12-02T00:00:00.000Z'),
        },
      ]),
    };
    documentRepo = {
      find: jest.fn().mockResolvedValue([
        {
          id: 1,
          status: 'approved',
          createdAt: new Date('2026-11-05T00:00:00.000Z'),
          reviewDate: new Date('2026-11-05T05:00:00.000Z'),
        },
      ]),
    };
    notificationRepo = {
      find: jest.fn().mockResolvedValue([
        {
          id: 1,
          type: 'recall_alert',
          severity: 'critical',
          createdAt: new Date('2026-11-20T09:05:00.000Z'),
        },
      ]),
    };
    ingredientRepo = {
      createQueryBuilder: jest.fn(() => {
        throw new Error('use fallback in unit mock');
      }),
      find: jest.fn().mockResolvedValue([
        {
          id: 1,
          name: 'Caramel Color E150d',
          isAllergen: false,
          additiveCode: 'E150d',
          hazardLevel: 'caution',
          product: { id: 2, category: 'Beverages' },
        },
        {
          id: 2,
          name: 'Almonds',
          isAllergen: true,
          allergenType: 'Tree Nut',
          hazardLevel: 'safe',
          product: { id: 1, category: 'Dairy' },
        },
      ]),
    };
    cache = {
      getOrSet: jest.fn(async (_key, _ttl, loader) => loader()),
      delByPrefix: jest.fn().mockResolvedValue(undefined),
    };

    service = new AnalyticsService(
      reportRepo,
      productRepo,
      ingredientRepo,
      alertRepo,
      batchRepo,
      documentRepo,
      notificationRepo,
      new AnalyticsEngine(),
      cache,
    );
  });

  it('aggregates all signals across repositories with category and date filtering', async () => {
    const result = await service.getAnalyticsDashboard({
      category: 'Dairy',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      tab: 'foods',
      page: 1,
      limit: 10,
    });

    expect(result.availableCategories).toEqual(['Beverages', 'Dairy']);
    expect(result.selectedCategory).toBe('Dairy');
    expect(result.scores.totalProducts).toBe(1);
    expect(result.scores.averageScore).toBe(72);
    expect(result.reports.total).toBe(1);
    expect(result.recalls.open).toBe(1);
    expect(result.harmfulIntake.count).toBe(1);
    expect(result.harmfulIntake.isProvisional).toBe(true);
    expect(result.flaggedFoods.items).toHaveLength(1);
    expect(result.flaggedFoods.items[0].productId).toBe(1);
    expect(result.flaggedIngredients.items).toHaveLength(0); // inactive tab stays empty
    expect(result.tabCounts.ingredients).toBe(1);
  });

  it('paginates active tab independently for ingredients and recalls', async () => {
    const ingView = await service.getAnalyticsDashboard({ tab: 'ingredients', page: 1, limit: 1 });
    expect(ingView.flaggedIngredients.items).toHaveLength(1);
    expect(ingView.flaggedIngredients.total).toBe(2);
    expect(ingView.flaggedIngredients.totalPages).toBe(2);
    expect(ingView.flaggedIngredients.hasNextPage).toBe(true);

    const recallView = await service.getAnalyticsDashboard({ tab: 'recalls', page: 1, limit: 10 });
    expect(recallView.recallLog.items).toHaveLength(1);
    expect(recallView.recallLog.items[0].referenceCode).toBe('RCL-1');
  });

  it('exports CSV and clears admin:analytics: cache prefix on domain events', async () => {
    const csv = await service.exportCsv({ category: 'Beverages' });
    expect(csv).toContain('Beverages');
    expect(csv).toContain('Cola Classic');

    service.handleAnalyticsInvalidation();
    expect(cache.delByPrefix).toHaveBeenCalledWith('admin:analytics:');
  });
});
