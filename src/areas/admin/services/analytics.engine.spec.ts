// Feature F10: Food safety analytics dashboard (AnalyticsEngine Unit Tests)
import { AnalyticsEngine } from './analytics.engine';

describe('AnalyticsEngine (Feature F10 Unit Tests)', () => {
  let engine: AnalyticsEngine;

  beforeEach(() => {
    engine = new AnalyticsEngine();
  });

  describe('parseStrictIsoDate & resolveDateRange', () => {
    it('accepts valid date windows and creates inclusive UTC boundaries', () => {
      const range = engine.resolveDateRange('2026-11-01', '2026-11-30');

      expect(range.warning).toBeNull();
      expect(range.startStr).toBe('2026-11-01');
      expect(range.endStr).toBe('2026-11-30');
      expect(range.label).toBe('2026-11-01 to 2026-11-30');
      expect(range.start?.toISOString()).toBe('2026-11-01T00:00:00.000Z');
      expect(range.end?.toISOString()).toBe('2026-11-30T23:59:59.999Z');
      expect(engine.isWithinRange('2026-11-30T22:00:00.000Z', range)).toBe(true);
      expect(engine.isWithinRange('2026-12-01T00:00:00.000Z', range)).toBe(false);
    });

    it('rejects impossible calendar dates and reversed ranges with a user warning', () => {
      expect(engine.parseStrictIsoDate('2026-02-30')).toBeNull();

      const invalidStart = engine.resolveDateRange('2026-02-30', '2026-03-05');
      expect(invalidStart.start).toBeNull();
      expect(invalidStart.warning).toContain('Start date');

      const reversed = engine.resolveDateRange('2026-12-10', '2026-12-01');
      expect(reversed.start).toBeNull();
      expect(reversed.end).toBeNull();
      expect(reversed.warning).toContain('End date cannot be earlier');
    });
  });

  describe('summarizeReports', () => {
    it('aggregates status/category counts and computes average response time from history and fallback', () => {
      // Arrange
      const reports = [
        {
          id: 1,
          productId: 10,
          category: 'contaminated',
          status: 'investigating',
          createdAt: '2026-11-10T08:00:00.000Z',
          history: [{ status: 'investigating', at: '2026-11-10T20:00:00.000Z' }], // 12 hrs
        },
        {
          id: 2,
          productId: 11,
          category: 'spoiled',
          status: 'resolved',
          createdAt: '2026-11-11T00:00:00.000Z',
          updatedAt: '2026-11-11T06:00:00.000Z', // 6 hrs fallback
        },
        {
          id: 3,
          productId: 10,
          category: 'contaminated',
          status: 'pending',
          createdAt: '2026-11-12T00:00:00.000Z',
        },
      ];

      // Act
      const summary = engine.summarizeReports(reports);

      // Assert
      expect(summary.total).toBe(3);
      expect(summary.openCount).toBe(2);
      expect(summary.resolvedCount).toBe(1);
      expect(summary.avgResponseHours).toBe(9);
      expect(summary.avgResponseLabel).toBe('9.0 hrs');
      expect(summary.byCategory[0]).toEqual(
        expect.objectContaining({ key: 'contaminated', count: 2, percent: 67 }),
      );
      expect(summary.byStatus.find((s) => s.key === 'pending')?.count).toBe(1);
    });

    it('handles empty reports safely', () => {
      const summary = engine.summarizeReports([]);

      expect(summary.total).toBe(0);
      expect(summary.avgResponseHours).toBeNull();
      expect(summary.avgResponseLabel).toBe('No closed cases yet');
    });
  });

  describe('computeScoreDistribution', () => {
    it('computes tier breakdown and per-category averages sorted lowest first', () => {
      const dist = engine.computeScoreDistribution([
        { id: 1, name: 'A', category: 'Dairy', status: 'active', qualityScore: 88 },
        { id: 2, name: 'B', category: 'Snacks', status: 'active', qualityScore: 42 },
        { id: 3, name: 'C', category: 'Snacks', status: 'active', qualityScore: 58 },
      ]);

      expect(dist.totalProducts).toBe(3);
      expect(dist.averageScore).toBe(62.7);
      expect(dist.minScore).toBe(42);
      expect(dist.maxScore).toBe(88);
      expect(dist.tier1Count).toBe(1);
      expect(dist.tier2Count).toBe(1);
      expect(dist.tier3Count).toBe(1);
      expect(dist.byCategory[0]).toEqual(
        expect.objectContaining({ category: 'Snacks', averageScore: 50, productCount: 2 }),
      );
    });

    it('returns zeros when no products match', () => {
      const dist = engine.computeScoreDistribution([]);
      expect(dist.totalProducts).toBe(0);
      expect(dist.averageScore).toBe(0);
      expect(dist.byCategory).toEqual([]);
    });
  });

  describe('summarizeRecalls & summarizeDocuments & summarizeHarmfulIntakeAlerts', () => {
    it('counts open/closed recalls, critical open, watchers, and closure duration', () => {
      const summary = engine.summarizeRecalls([
        {
          id: 1,
          referenceCode: 'RCL-1',
          productId: 10,
          productName: 'Milk',
          alertType: 'recall',
          severity: 'critical',
          status: 'open',
          title: 'Dairy recall',
          issuedAt: '2026-11-20T00:00:00.000Z',
          watchersNotifiedCount: 5,
        },
        {
          id: 2,
          referenceCode: 'ADV-2',
          productId: 11,
          productName: 'Juice',
          alertType: 'advisory',
          severity: 'warning',
          status: 'closed',
          title: 'Label smudge',
          issuedAt: '2026-11-01T00:00:00.000Z',
          closedAt: '2026-11-04T00:00:00.000Z', // 72 hrs = 3.0 days
          watchersNotifiedCount: 2,
        },
      ]);

      expect(summary.total).toBe(2);
      expect(summary.open).toBe(1);
      expect(summary.closed).toBe(1);
      expect(summary.criticalOpen).toBe(1);
      expect(summary.recalls).toBe(1);
      expect(summary.advisories).toBe(1);
      expect(summary.watchersNotifiedTotal).toBe(7);
      expect(summary.avgResolutionHours).toBe(72);
      expect(summary.avgResolutionLabel).toBe('3.0 days');
    });

    it('summarizes document review turnaround and labels N2 proxy honestly', () => {
      const docs = engine.summarizeDocuments([
        {
          id: 1,
          status: 'approved',
          createdAt: '2026-11-01T00:00:00.000Z',
          reviewDate: '2026-11-01T00:30:00.000Z', // 0.5 hr -> '< 1 hr'
        },
        { id: 2, status: 'pending' },
        { id: 3, status: 'rejected' },
      ]);

      expect(docs.approved).toBe(1);
      expect(docs.pending).toBe(1);
      expect(docs.rejected).toBe(1);
      expect(docs.avgReviewLabel).toBe('< 1 hr');

      const proxy = engine.summarizeHarmfulIntakeAlerts([
        { id: 1, type: 'recall_alert', severity: 'critical', createdAt: '2026-11-20T00:00:00.000Z' },
        { id: 2, type: 'score_change', severity: 'info', createdAt: '2026-11-20T00:00:00.000Z' },
        { id: 3, type: 'recall_alert', severity: 'warning', createdAt: '2026-11-21T00:00:00.000Z' },
      ]);

      expect(proxy.count).toBe(2);
      expect(proxy.criticalCount).toBe(1);
      expect(proxy.warningCount).toBe(1);
      expect(proxy.isProvisional).toBe(true);
    });
  });

  describe('buildTopFlaggedFoods & buildTopFlaggedIngredients', () => {
    it('ranks flagged foods across reports, alerts, and flagged batches', () => {
      const productMap = new Map([
        [10, { id: 10, name: 'Milk', brand: 'BrandA', category: 'Dairy', status: 'active', qualityScore: 55 }],
        [11, { id: 11, name: 'Soda', brand: 'BrandB', category: 'Beverages', status: 'active', qualityScore: 48 }],
      ]);

      const rows = engine.buildTopFlaggedFoods(
        [
          { id: 1, productId: 10, category: 'spoiled', status: 'pending', createdAt: '2026-11-01T00:00:00Z' },
          { id: 2, productId: 10, category: 'damaged', status: 'resolved', createdAt: '2026-11-02T00:00:00Z' },
        ],
        [
          {
            id: 1,
            referenceCode: 'RCL-1',
            productId: 10,
            productName: 'Milk',
            alertType: 'recall',
            severity: 'critical',
            status: 'open',
            title: 'Recall',
            issuedAt: '2026-11-03T00:00:00Z',
          },
        ],
        [
          { id: 1, batchCode: 'B-1', productId: 11, productName: 'Soda', flaggedStatus: 'suspicious' },
          { id: 2, batchCode: 'B-2', productId: 11, productName: 'Soda', flaggedStatus: 'active' },
        ],
        productMap,
      );

      expect(rows[0].productId).toBe(10);
      expect(rows[0].totalFlags).toBe(3);
      expect(rows[1].productId).toBe(11);
      expect(rows[1].flaggedBatchCount).toBe(1);
    });

    it('groups flagged ingredients case-insensitively and elevates highest hazard level', () => {
      const rows = engine.buildTopFlaggedIngredients([
        { id: 1, name: 'Sodium Benzoate', isAllergen: false, additiveCode: 'E211', hazardLevel: 'caution', product: { id: 1 } },
        { id: 2, name: 'sodium benzoate', isAllergen: false, hazardLevel: 'warning', product: { id: 2 } },
        { id: 3, name: 'Peanuts', isAllergen: true, allergenType: 'Peanut', hazardLevel: 'safe', product: { id: 1 } },
        { id: 4, name: 'Water', isAllergen: false, hazardLevel: 'safe', product: { id: 1 } },
      ]);

      expect(rows).toHaveLength(2);
      expect(rows[0].name).toBe('Sodium Benzoate');
      expect(rows[0].productCount).toBe(2);
      expect(rows[0].hazardLevel).toBe('warning');
      expect(rows[0].additiveCode).toBe('E211');
      expect(rows[1].name).toBe('Peanuts');
      expect(rows[1].isAllergen).toBe(true);
    });
  });

  describe('buildCsvExport', () => {
    it('formats CSV output and neutralizes spreadsheet formula injection', () => {
      const csv = engine.buildCsvExport({
        dateLabel: 'All recorded dates',
        categoryLabel: 'All categories',
        reports: engine.summarizeReports([]),
        scores: engine.computeScoreDistribution([]),
        recalls: engine.summarizeRecalls([]),
        documents: engine.summarizeDocuments([]),
        harmfulIntake: engine.summarizeHarmfulIntakeAlerts([]),
        flaggedFoods: [
          {
            productId: 1,
            productName: '=SUM(A1:A2)',
            brand: 'Test, "Brand"',
            category: 'Snacks',
            qualityScore: 40,
            status: 'active',
            reportCount: 1,
            alertCount: 0,
            flaggedBatchCount: 0,
            totalFlags: 1,
            severityClass: '',
          },
        ],
        flaggedIngredients: [],
      });

      expect(csv).toContain('TrueLabel Food Safety Analytics Export');
      expect(csv).toContain("'=SUM(A1:A2)");
      expect(csv).toContain('"Test, ""Brand"""');
    });
  });
});
