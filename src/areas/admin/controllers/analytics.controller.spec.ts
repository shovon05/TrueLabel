// Feature F10: Food safety analytics dashboard (AnalyticsController Unit Tests)
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from '../services/analytics.service';

describe('AnalyticsController (Feature F10 Unit Tests)', () => {
  let controller: AnalyticsController;
  let analyticsService: jest.Mocked<AnalyticsService>;

  beforeEach(() => {
    analyticsService = {
      getAnalyticsDashboard: jest.fn().mockResolvedValue({
        dateRange: {
          start: null,
          end: null,
          startStr: '2026-11-01',
          endStr: '2026-11-30',
          label: '2026-11-01 to 2026-11-30',
          warning: null,
        },
        selectedCategory: 'all',
        availableCategories: ['Dairy', 'Snacks'],
        activeTab: 'ingredients',
        reports: { total: 4, openCount: 2, resolvedCount: 2, avgResponseHours: 5, avgResponseLabel: '5.0 hrs', byStatus: [], byCategory: [] },
        scores: { totalProducts: 10, averageScore: 71.5, minScore: 30, maxScore: 95, tier1Count: 4, tier2Count: 4, tier3Count: 2, tier1Percent: 40, tier2Percent: 40, tier3Percent: 20, byCategory: [] },
        recalls: { total: 2, open: 1, closed: 1, recalls: 1, advisories: 1, criticalOpen: 1, warningOpen: 0, infoOpen: 0, avgResolutionHours: 24, avgResolutionLabel: '24.0 hrs', watchersNotifiedTotal: 5 },
        documents: { total: 3, pending: 1, approved: 2, rejected: 0, avgReviewHours: 4, avgReviewLabel: '4.0 hrs' },
        harmfulIntake: { count: 2, criticalCount: 1, warningCount: 1, isProvisional: true, label: 'Recall alerts sent (N2 proxy)', explanation: 'Proxy' },
        tabCounts: { foods: 2, ingredients: 12, recalls: 2 },
        flaggedFoods: { items: [], total: 0, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
        flaggedIngredients: { items: [], total: 12, page: 2, limit: 10, totalPages: 2, hasNextPage: false, hasPrevPage: true },
        recallLog: { items: [], total: 0, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
        generatedAtFormatted: '2027-01-01 10:00 UTC',
      }),
      exportCsv: jest.fn().mockResolvedValue('Metric,Value\r\nTotal,4\r\n'),
    } as any;

    controller = new AnalyticsController(analyticsService);
  });

  it('passes active tab pagination metadata and filter state to the view', async () => {
    const req: any = { session: { user: { id: 4, role: 'admin', name: 'Admin' } } };

    const vm = await controller.getAnalyticsPage(
      { tab: 'ingredients', startDate: '2026-11-01', endDate: '2026-11-30', page: 2 },
      req,
    );

    expect(analyticsService.getAnalyticsDashboard).toHaveBeenCalledWith(
      expect.objectContaining({ tab: 'ingredients', page: 2 }),
    );
    expect(vm.activeNav).toBe('analytics');
    expect(vm.selectedCategory).toBe('');
    expect(vm.selectedCategoryRaw).toBe('all');
    expect(vm.page).toBe(2);
    expect(vm.total).toBe(12);
    expect(vm.totalPages).toBe(2);
    expect(vm.itemName).toBe('flagged ingredients');
    expect(vm.baseUrl).toBe('/admin/analytics?');
  });

  it('streams downloadable CSV export with proper headers', async () => {
    const res: any = {
      setHeader: jest.fn(),
      send: jest.fn(),
    };

    await controller.exportCsv({ category: 'Dairy' }, res);

    expect(analyticsService.exportCsv).toHaveBeenCalledWith({ category: 'Dairy' });
    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
    expect(res.setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename="truelabel-safety-analytics.csv"',
    );
    expect(res.send).toHaveBeenCalledWith('Metric,Value\r\nTotal,4\r\n');
  });
});
