// Feature F10: Food safety analytics dashboard (Pure Domain Engine — Zero DB Dependencies)
import { Injectable } from '@nestjs/common';

export interface DateRangeResult {
  start: Date | null;
  end: Date | null;
  startStr: string;
  endStr: string;
  label: string;
  warning: string | null;
}

export interface AnalyticsReportRecord {
  id: number;
  productId: number;
  category: string;
  status: string;
  batchCode?: string | null;
  referenceNumber?: string | null;
  history?: Array<{ status: string; at: string; note?: string }> | null;
  createdAt: Date | string;
  updatedAt?: Date | string | null;
}

export interface AnalyticsProductRecord {
  id: number;
  name: string;
  brand?: string | null;
  category: string;
  barcode?: string | null;
  status: string;
  qualityScore: number;
}

export interface AnalyticsIngredientRecord {
  id: number;
  name: string;
  isAllergen: boolean;
  allergenType?: string | null;
  additiveCode?: string | null;
  hazardLevel: string;
  analysisStatus?: string | null;
  productId?: number | null;
  product?: { id: number; category?: string | null } | null;
}

export interface AnalyticsAlertRecord {
  id: number;
  referenceCode: string;
  productId: number;
  productName: string;
  productBrand?: string | null;
  batchCode?: string | null;
  alertType: string;
  severity: string;
  status: string;
  title: string;
  issuedAt: Date | string;
  closedAt?: Date | string | null;
  watchersNotifiedCount?: number;
}

export interface AnalyticsBatchRecord {
  id: number;
  batchCode: string;
  productId?: number | null;
  productName: string;
  flaggedStatus: string;
  flaggedAt?: Date | string | null;
  createdAt?: Date | string | null;
}

export interface AnalyticsDocumentRecord {
  id: number;
  status: string;
  expiryDate?: string | null;
  createdAt?: Date | string | null;
  reviewDate?: Date | string | null;
}

export interface AnalyticsNotificationRecord {
  id: number;
  type: string;
  severity: string;
  createdAt: Date | string;
}

export interface BreakdownRow {
  key: string;
  label: string;
  count: number;
  percent: number;
  barClass: string;
}

export interface CategoryScoreRow {
  category: string;
  productCount: number;
  averageScore: number;
  barClass: string;
}

export interface FlaggedFoodRow {
  productId: number;
  productName: string;
  brand: string;
  category: string;
  qualityScore: number;
  status: string;
  reportCount: number;
  alertCount: number;
  flaggedBatchCount: number;
  totalFlags: number;
  severityClass: string;
}

export interface FlaggedIngredientRow {
  name: string;
  productCount: number;
  hazardLevel: 'warning' | 'caution' | 'safe';
  hazardLabel: string;
  hazardBadgeClass: string;
  isAllergen: boolean;
  allergenType: string | null;
  additiveCode: string | null;
}

export interface RecallLogRow {
  id: number;
  referenceCode: string;
  productId: number;
  productName: string;
  batchCode: string | null;
  alertTypeLabel: string;
  severityLabel: string;
  severityBadgeClass: string;
  status: string;
  statusLabel: string;
  statusBadgeClass: string;
  title: string;
  issuedAtFormatted: string;
  closedAtFormatted: string | null;
  resolutionLabel: string;
  watchersNotifiedCount: number;
}

export interface ReportSummary {
  total: number;
  openCount: number;
  resolvedCount: number;
  avgResponseHours: number | null;
  avgResponseLabel: string;
  byStatus: BreakdownRow[];
  byCategory: BreakdownRow[];
}

export interface ScoreSummary {
  totalProducts: number;
  averageScore: number;
  minScore: number;
  maxScore: number;
  tier1Count: number;
  tier2Count: number;
  tier3Count: number;
  tier1Percent: number;
  tier2Percent: number;
  tier3Percent: number;
  byCategory: CategoryScoreRow[];
}

export interface RecallSummary {
  total: number;
  open: number;
  closed: number;
  recalls: number;
  advisories: number;
  criticalOpen: number;
  warningOpen: number;
  infoOpen: number;
  avgResolutionHours: number | null;
  avgResolutionLabel: string;
  watchersNotifiedTotal: number;
}

export interface DocumentComplianceSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  avgReviewHours: number | null;
  avgReviewLabel: string;
}

export interface HarmfulIntakeProxySummary {
  count: number;
  criticalCount: number;
  warningCount: number;
  isProvisional: boolean;
  label: string;
  explanation: string;
}

export interface AnalyticsCsvPayload {
  dateLabel: string;
  categoryLabel: string;
  reports: ReportSummary;
  scores: ScoreSummary;
  recalls: RecallSummary;
  documents: DocumentComplianceSummary;
  harmfulIntake: HarmfulIntakeProxySummary;
  flaggedFoods: FlaggedFoodRow[];
  flaggedIngredients: FlaggedIngredientRow[];
}

const REPORT_STATUS_META: Array<{ key: string; label: string; barClass: string }> = [
  { key: 'pending', label: 'Submitted', barClass: 'bg-amber-600 dark:bg-amber-500' },
  { key: 'investigating', label: 'Under review', barClass: 'bg-blue-700 dark:bg-blue-500' },
  { key: 'confirmed', label: 'Confirmed', barClass: 'bg-rose-700 dark:bg-rose-500' },
  { key: 'resolved', label: 'Resolved', barClass: 'bg-emerald-700 dark:bg-emerald-500' },
  { key: 'dismissed', label: 'Rejected', barClass: 'bg-slate-500 dark:bg-slate-400' },
];

const REPORT_CATEGORY_META: Array<{ key: string; label: string; barClass: string }> = [
  { key: 'contaminated', label: 'Contaminated', barClass: 'bg-rose-700 dark:bg-rose-500' },
  { key: 'counterfeit', label: 'Counterfeit', barClass: 'bg-red-800 dark:bg-red-600' },
  { key: 'spoiled', label: 'Spoiled', barClass: 'bg-amber-600 dark:bg-amber-500' },
  { key: 'mislabelled', label: 'Mislabelled', barClass: 'bg-indigo-700 dark:bg-indigo-500' },
  { key: 'damaged', label: 'Damaged packaging', barClass: 'bg-slate-600 dark:bg-slate-400' },
];

const HAZARD_RANK: Record<string, number> = {
  warning: 0,
  caution: 1,
  safe: 2,
};

@Injectable()
export class AnalyticsEngine {
  /**
   * Strictly parse a YYYY-MM-DD calendar date without JavaScript rollover.
   */
  parseStrictIsoDate(dateStr?: string | null): Date | null {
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
   * Resolve and validate optional start/end query dates into inclusive UTC bounds.
   */
  resolveDateRange(startDate?: string | null, endDate?: string | null): DateRangeResult {
    const cleanStart = startDate?.trim() || '';
    const cleanEnd = endDate?.trim() || '';

    const parsedStart = cleanStart ? this.parseStrictIsoDate(cleanStart) : null;
    const parsedEndStart = cleanEnd ? this.parseStrictIsoDate(cleanEnd) : null;

    if (cleanStart && !parsedStart) {
      return {
        start: null,
        end: null,
        startStr: '',
        endStr: '',
        label: 'All recorded dates',
        warning: 'Start date was ignored because it did not use valid YYYY-MM-DD format.',
      };
    }

    if (cleanEnd && !parsedEndStart) {
      return {
        start: null,
        end: null,
        startStr: '',
        endStr: '',
        label: 'All recorded dates',
        warning: 'End date was ignored because it did not use valid YYYY-MM-DD format.',
      };
    }

    if (parsedStart && parsedEndStart && parsedEndStart.getTime() < parsedStart.getTime()) {
      return {
        start: null,
        end: null,
        startStr: '',
        endStr: '',
        label: 'All recorded dates',
        warning: 'End date cannot be earlier than start date. Showing all recorded dates instead.',
      };
    }

    const end = parsedEndStart
      ? new Date(Date.UTC(
          parsedEndStart.getUTCFullYear(),
          parsedEndStart.getUTCMonth(),
          parsedEndStart.getUTCDate(),
          23,
          59,
          59,
          999,
        ))
      : null;

    let label = 'All recorded dates';
    if (cleanStart && cleanEnd) label = `${cleanStart} to ${cleanEnd}`;
    else if (cleanStart) label = `From ${cleanStart}`;
    else if (cleanEnd) label = `Through ${cleanEnd}`;

    return {
      start: parsedStart,
      end,
      startStr: cleanStart,
      endStr: cleanEnd,
      label,
      warning: null,
    };
  }

  /**
   * Check whether a timestamp falls inside an inclusive DateRangeResult.
   */
  isWithinRange(value: Date | string | null | undefined, range: DateRangeResult): boolean {
    if (!range.start && !range.end) return true;
    if (!value) return false;
    const ms = new Date(value).getTime();
    if (Number.isNaN(ms)) return false;
    if (range.start && ms < range.start.getTime()) return false;
    if (range.end && ms > range.end.getTime()) return false;
    return true;
  }

  /**
   * Aggregate complaints by status and category plus average first-response time.
   */
  summarizeReports(reports: AnalyticsReportRecord[]): ReportSummary {
    const total = reports.length;
    const statusCounts = new Map<string, number>();
    const categoryCounts = new Map<string, number>();
    let openCount = 0;
    let resolvedCount = 0;
    const responseDurationsHours: number[] = [];

    for (const r of reports) {
      statusCounts.set(r.status, (statusCounts.get(r.status) || 0) + 1);
      categoryCounts.set(r.category, (categoryCounts.get(r.category) || 0) + 1);

      if (r.status === 'pending' || r.status === 'investigating' || r.status === 'confirmed') {
        openCount += 1;
      } else if (r.status === 'resolved') {
        resolvedCount += 1;
      }

      const firstResponseHrs = this.computeFirstResponseHours(r);
      if (firstResponseHrs !== null) {
        responseDurationsHours.push(firstResponseHrs);
      }
    }

    const byStatus: BreakdownRow[] = REPORT_STATUS_META.map((meta) => {
      const count = statusCounts.get(meta.key) || 0;
      return {
        key: meta.key,
        label: meta.label,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
        barClass: meta.barClass,
      };
    });

    const byCategory: BreakdownRow[] = REPORT_CATEGORY_META.map((meta) => {
      const count = categoryCounts.get(meta.key) || 0;
      return {
        key: meta.key,
        label: meta.label,
        count,
        percent: total > 0 ? Math.round((count / total) * 100) : 0,
        barClass: meta.barClass,
      };
    }).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));

    const avgResponseHours =
      responseDurationsHours.length > 0
        ? Math.round(
            (responseDurationsHours.reduce((sum, h) => sum + h, 0) /
              responseDurationsHours.length) *
              10,
          ) / 10
        : null;

    return {
      total,
      openCount,
      resolvedCount,
      avgResponseHours,
      avgResponseLabel: this.formatDuration(avgResponseHours),
      byStatus,
      byCategory,
    };
  }

  /**
   * Compute quality score distribution and per-category averages.
   */
  computeScoreDistribution(products: AnalyticsProductRecord[]): ScoreSummary {
    const totalProducts = products.length;
    if (totalProducts === 0) {
      return {
        totalProducts: 0,
        averageScore: 0,
        minScore: 0,
        maxScore: 0,
        tier1Count: 0,
        tier2Count: 0,
        tier3Count: 0,
        tier1Percent: 0,
        tier2Percent: 0,
        tier3Percent: 0,
        byCategory: [],
      };
    }

    let sum = 0;
    let minScore = 100;
    let maxScore = 0;
    let tier1Count = 0;
    let tier2Count = 0;
    let tier3Count = 0;
    const categoryBuckets = new Map<string, { sum: number; count: number }>();

    for (const p of products) {
      const score = Number(p.qualityScore ?? 0);
      sum += score;
      if (score < minScore) minScore = score;
      if (score > maxScore) maxScore = score;

      if (score >= 80) tier1Count += 1;
      else if (score >= 50) tier2Count += 1;
      else tier3Count += 1;

      const cat = p.category || 'Uncategorized';
      const bucket = categoryBuckets.get(cat) || { sum: 0, count: 0 };
      bucket.sum += score;
      bucket.count += 1;
      categoryBuckets.set(cat, bucket);
    }

    const byCategory: CategoryScoreRow[] = Array.from(categoryBuckets.entries())
      .map(([category, b]) => {
        const avg = Math.round((b.sum / b.count) * 10) / 10;
        const barClass =
          avg >= 80
            ? 'bg-emerald-700 dark:bg-emerald-500'
            : avg >= 50
              ? 'bg-amber-600 dark:bg-amber-500'
              : 'bg-rose-700 dark:bg-rose-500';
        return {
          category,
          productCount: b.count,
          averageScore: avg,
          barClass,
        };
      })
      .sort((a, b) => a.averageScore - b.averageScore || b.productCount - a.productCount);

    return {
      totalProducts,
      averageScore: Math.round((sum / totalProducts) * 10) / 10,
      minScore: Math.round(minScore),
      maxScore: Math.round(maxScore),
      tier1Count,
      tier2Count,
      tier3Count,
      tier1Percent: Math.round((tier1Count / totalProducts) * 100),
      tier2Percent: Math.round((tier2Count / totalProducts) * 100),
      tier3Percent: Math.round((tier3Count / totalProducts) * 100),
      byCategory,
    };
  }

  /**
   * Summarize F08 recall and safety advisory records including resolution time.
   */
  summarizeRecalls(alerts: AnalyticsAlertRecord[]): RecallSummary {
    let open = 0;
    let closed = 0;
    let recalls = 0;
    let advisories = 0;
    let criticalOpen = 0;
    let warningOpen = 0;
    let infoOpen = 0;
    let watchersNotifiedTotal = 0;
    const resolutionHours: number[] = [];

    for (const a of alerts) {
      watchersNotifiedTotal += Number(a.watchersNotifiedCount || 0);
      if (a.alertType === 'recall') recalls += 1;
      else advisories += 1;

      if (a.status === 'open') {
        open += 1;
        if (a.severity === 'critical') criticalOpen += 1;
        else if (a.severity === 'warning') warningOpen += 1;
        else infoOpen += 1;
      } else {
        closed += 1;
        if (a.issuedAt && a.closedAt) {
          const diffHrs =
            (new Date(a.closedAt).getTime() - new Date(a.issuedAt).getTime()) /
            3_600_000;
          if (Number.isFinite(diffHrs) && diffHrs >= 0) {
            resolutionHours.push(diffHrs);
          }
        }
      }
    }

    const avgResolutionHours =
      resolutionHours.length > 0
        ? Math.round(
            (resolutionHours.reduce((s, h) => s + h, 0) / resolutionHours.length) * 10,
          ) / 10
        : null;

    return {
      total: alerts.length,
      open,
      closed,
      recalls,
      advisories,
      criticalOpen,
      warningOpen,
      infoOpen,
      avgResolutionHours,
      avgResolutionLabel: this.formatDuration(avgResolutionHours),
      watchersNotifiedTotal,
    };
  }

  /**
   * Summarize F06 safety document review compliance and turnaround time.
   */
  summarizeDocuments(documents: AnalyticsDocumentRecord[]): DocumentComplianceSummary {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    const reviewHours: number[] = [];

    for (const d of documents) {
      if (d.status === 'pending') pending += 1;
      else if (d.status === 'approved') approved += 1;
      else if (d.status === 'rejected') rejected += 1;

      if (d.createdAt && d.reviewDate) {
        const diffHrs =
          (new Date(d.reviewDate).getTime() - new Date(d.createdAt).getTime()) /
          3_600_000;
        if (Number.isFinite(diffHrs) && diffHrs >= 0) {
          reviewHours.push(diffHrs);
        }
      }
    }

    const avgReviewHours =
      reviewHours.length > 0
        ? Math.round((reviewHours.reduce((s, h) => s + h, 0) / reviewHours.length) * 10) / 10
        : null;

    return {
      total: documents.length,
      pending,
      approved,
      rejected,
      avgReviewHours,
      avgReviewLabel: this.formatDuration(avgReviewHours),
    };
  }

  /**
   * Count real N2 HarmfulIntakeAlert records (or fall back to recall_alert notifications proxy).
   */
  summarizeRealHarmfulIntakeAlerts(
    alerts: Array<{ severity: string; isAcknowledged?: boolean }>,
  ): HarmfulIntakeProxySummary {
    const criticalCount = alerts.filter((a) => a.severity === 'critical').length;
    const warningCount = alerts.filter((a) => a.severity === 'warning').length;
    const activeCount = alerts.filter((a) => !a.isAcknowledged).length;

    return {
      count: alerts.length,
      criticalCount,
      warningCount,
      isProvisional: false,
      label: `${activeCount} active (${criticalCount} critical)`,
      explanation:
        'Live count calculated directly from N2 harmful_intake_alerts records (allergen conflicts, F08 recalls, F07 batch flags/expiry, and daily nutrient threshold alerts).',
    };
  }

  /**
   * Count recall-triggered notifications as an honest provisional proxy until N2 ships.
   */
  summarizeHarmfulIntakeAlerts(
    notifications: AnalyticsNotificationRecord[],
  ): HarmfulIntakeProxySummary {
    const recallAlerts = notifications.filter((n) => n.type === 'recall_alert');
    const criticalCount = recallAlerts.filter((n) => n.severity === 'critical').length;
    const warningCount = recallAlerts.filter((n) => n.severity === 'warning').length;

    return {
      count: recallAlerts.length,
      criticalCount,
      warningCount,
      isProvisional: true,
      label: 'Recall alerts sent (N2 proxy)',
      explanation:
        'Live count of recall_alert notifications delivered to users. Switches automatically to dedicated N2 HarmfulIntakeAlert rows once intake tracking is deployed.',
    };
  }

  /**
   * Rank frequently flagged foods combining complaints, recalls/advisories, and flagged batches.
   */
  buildTopFlaggedFoods(
    reports: AnalyticsReportRecord[],
    alerts: AnalyticsAlertRecord[],
    batches: AnalyticsBatchRecord[],
    productMap: Map<number, AnalyticsProductRecord>,
  ): FlaggedFoodRow[] {
    const bucket = new Map<
      number,
      { reportCount: number; alertCount: number; flaggedBatchCount: number }
    >();

    const touch = (id: number) => {
      let row = bucket.get(id);
      if (!row) {
        row = { reportCount: 0, alertCount: 0, flaggedBatchCount: 0 };
        bucket.set(id, row);
      }
      return row;
    };

    for (const r of reports) {
      if (productMap.has(r.productId)) {
        touch(r.productId).reportCount += 1;
      }
    }

    for (const a of alerts) {
      if (productMap.has(a.productId)) {
        touch(a.productId).alertCount += 1;
      }
    }

    for (const b of batches) {
      if (
        b.productId &&
        (b.flaggedStatus === 'recalled' || b.flaggedStatus === 'suspicious') &&
        productMap.has(b.productId)
      ) {
        touch(b.productId).flaggedBatchCount += 1;
      }
    }

    return Array.from(bucket.entries())
      .map(([productId, counts]) => {
        const product = productMap.get(productId)!;
        const totalFlags =
          counts.reportCount + counts.alertCount + counts.flaggedBatchCount;
        const severityClass =
          counts.alertCount > 0 || totalFlags >= 3
            ? 'text-rose-700 dark:text-rose-400 font-bold'
            : 'text-amber-700 dark:text-amber-400 font-semibold';
        return {
          productId,
          productName: product.name,
          brand: product.brand || 'Unbranded',
          category: product.category || 'Uncategorized',
          qualityScore: Math.round(Number(product.qualityScore ?? 0)),
          status: product.status,
          reportCount: counts.reportCount,
          alertCount: counts.alertCount,
          flaggedBatchCount: counts.flaggedBatchCount,
          totalFlags,
          severityClass,
        };
      })
      .sort(
        (a, b) =>
          b.totalFlags - a.totalFlags ||
          b.alertCount - a.alertCount ||
          a.qualityScore - b.qualityScore,
      );
  }

  /**
   * Rank frequently flagged ingredients (warning, caution, or declared allergens) across products.
   */
  buildTopFlaggedIngredients(ingredients: AnalyticsIngredientRecord[]): FlaggedIngredientRow[] {
    const map = new Map<
      string,
      {
        name: string;
        productIds: Set<number>;
        rawCount: number;
        hazardLevel: 'warning' | 'caution' | 'safe';
        isAllergen: boolean;
        allergenType: string | null;
        additiveCode: string | null;
      }
    >();

    for (const ing of ingredients) {
      const isFlagged =
        ing.hazardLevel === 'warning' ||
        ing.hazardLevel === 'caution' ||
        Boolean(ing.isAllergen);
      if (!isFlagged) continue;

      const rawName = (ing.name || '').trim();
      if (!rawName) continue;
      const key = rawName.toLowerCase();

      let entry = map.get(key);
      if (!entry) {
        entry = {
          name: rawName,
          productIds: new Set<number>(),
          rawCount: 0,
          hazardLevel:
            ing.hazardLevel === 'warning'
              ? 'warning'
              : ing.hazardLevel === 'caution'
                ? 'caution'
                : 'safe',
          isAllergen: Boolean(ing.isAllergen),
          allergenType: ing.allergenType || null,
          additiveCode: ing.additiveCode || null,
        };
        map.set(key, entry);
      }

      const pid = ing.productId ?? ing.product?.id ?? null;
      if (pid) entry.productIds.add(pid);
      entry.rawCount += 1;

      if ((HAZARD_RANK[ing.hazardLevel] ?? 2) < (HAZARD_RANK[entry.hazardLevel] ?? 2)) {
        entry.hazardLevel = ing.hazardLevel as 'warning' | 'caution' | 'safe';
      }
      if (ing.isAllergen) {
        entry.isAllergen = true;
        if (!entry.allergenType && ing.allergenType) entry.allergenType = ing.allergenType;
      }
      if (!entry.additiveCode && ing.additiveCode) {
        entry.additiveCode = ing.additiveCode;
      }
    }

    return Array.from(map.values())
      .map((item) => {
        const hazardLabel =
          item.hazardLevel === 'warning'
            ? 'Restricted / warning'
            : item.hazardLevel === 'caution'
              ? 'Caution / ADI'
              : 'Allergen watch';
        const hazardBadgeClass =
          item.hazardLevel === 'warning'
            ? 'bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-800'
            : item.hazardLevel === 'caution'
              ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border-amber-200 dark:border-amber-800'
              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
        return {
          name: item.name,
          productCount: item.productIds.size > 0 ? item.productIds.size : item.rawCount,
          hazardLevel: item.hazardLevel,
          hazardLabel,
          hazardBadgeClass,
          isAllergen: item.isAllergen,
          allergenType: item.allergenType,
          additiveCode: item.additiveCode,
        };
      })
      .sort(
        (a, b) =>
          b.productCount - a.productCount ||
          (HAZARD_RANK[a.hazardLevel] ?? 2) - (HAZARD_RANK[b.hazardLevel] ?? 2) ||
          a.name.localeCompare(b.name),
      );
  }

  /**
   * Format recall records for the paginated recall timeline tab.
   */
  formatRecallLog(alerts: AnalyticsAlertRecord[]): RecallLogRow[] {
    return [...alerts]
      .sort(
        (a, b) =>
          new Date(b.issuedAt).getTime() - new Date(a.issuedAt).getTime() ||
          b.id - a.id,
      )
      .map((a) => {
        const isOpen = a.status === 'open';
        const resolutionHours =
          !isOpen && a.issuedAt && a.closedAt
            ? (new Date(a.closedAt).getTime() - new Date(a.issuedAt).getTime()) /
              3_600_000
            : null;
        const severityBadgeClass =
          a.severity === 'critical'
            ? 'bg-rose-700 text-white border-rose-800'
            : a.severity === 'warning'
              ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700'
              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
        return {
          id: a.id,
          referenceCode: a.referenceCode,
          productId: a.productId,
          productName: a.productName,
          batchCode: a.batchCode || null,
          alertTypeLabel: a.alertType === 'recall' ? 'Recall' : 'Advisory',
          severityLabel:
            a.severity === 'critical'
              ? 'Class I Critical'
              : a.severity === 'warning'
                ? 'Class II Warning'
                : 'Advisory',
          severityBadgeClass,
          status: a.status,
          statusLabel: isOpen ? 'Open' : 'Closed',
          statusBadgeClass: isOpen
            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 border-slate-900 dark:border-slate-100'
            : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
          title: a.title,
          issuedAtFormatted: this.formatTimestamp(a.issuedAt),
          closedAtFormatted: a.closedAt ? this.formatTimestamp(a.closedAt) : null,
          resolutionLabel: isOpen ? 'Active' : this.formatDuration(resolutionHours),
          watchersNotifiedCount: Number(a.watchersNotifiedCount || 0),
        };
      });
  }

  /**
   * Format a human-readable duration from hours.
   */
  formatDuration(hours: number | null): string {
    if (hours === null || !Number.isFinite(hours)) return 'No closed cases yet';
    if (hours < 1) return '< 1 hr';
    if (hours < 48) return `${hours.toFixed(1)} hrs`;
    return `${(hours / 24).toFixed(1)} days`;
  }

  /**
   * Build RFC 4180 CSV export with spreadsheet formula-injection neutralization.
   */
  buildCsvExport(payload: AnalyticsCsvPayload): string {
    const lines: string[] = [];
    const pushRow = (cols: Array<string | number | null | undefined>) => {
      lines.push(cols.map((c) => this.csvCell(c)).join(','));
    };

    pushRow(['TrueLabel Food Safety Analytics Export']);
    pushRow(['Date range', payload.dateLabel]);
    pushRow(['Category', payload.categoryLabel]);
    lines.push('');

    pushRow(['Metric', 'Value', 'Notes']);
    pushRow(['Products evaluated', payload.scores.totalProducts, `Avg score: ${payload.scores.averageScore}`]);
    pushRow(['Total complaints', payload.reports.total, `Open: ${payload.reports.openCount}, Resolved: ${payload.reports.resolvedCount}`]);
    pushRow(['Average complaint response', payload.reports.avgResponseLabel, 'First transition timestamp']);
    pushRow(['Total recalls & advisories', payload.recalls.total, `Open: ${payload.recalls.open}, Closed: ${payload.recalls.closed}, Critical open: ${payload.recalls.criticalOpen}`]);
    pushRow(['Average recall closure time', payload.recalls.avgResolutionLabel, 'Issued to closed']);
    pushRow(['Safety documents reviewed', payload.documents.approved + payload.documents.rejected, `Pending: ${payload.documents.pending}`]);
    pushRow(['Harmful-intake proxy alerts (N2 pending)', payload.harmfulIntake.count, 'recall_alert notifications delivered']);
    lines.push('');

    pushRow(['Report Status', 'Count', 'Share (%)']);
    for (const row of payload.reports.byStatus) {
      pushRow([row.label, row.count, row.percent]);
    }
    lines.push('');

    pushRow(['Report Category', 'Count', 'Share (%)']);
    for (const row of payload.reports.byCategory) {
      pushRow([row.label, row.count, row.percent]);
    }
    lines.push('');

    pushRow(['Flagged Food', 'Brand', 'Category', 'Quality Score', 'Complaints', 'Alerts', 'Flagged Batches', 'Total Flags']);
    for (const f of payload.flaggedFoods) {
      pushRow([f.productName, f.brand, f.category, f.qualityScore, f.reportCount, f.alertCount, f.flaggedBatchCount, f.totalFlags]);
    }
    lines.push('');

    pushRow(['Flagged Ingredient', 'Products Affected', 'Hazard Level', 'Allergen', 'Additive Code']);
    for (const i of payload.flaggedIngredients) {
      pushRow([i.name, i.productCount, i.hazardLabel, i.isAllergen ? i.allergenType || 'Yes' : 'No', i.additiveCode || '']);
    }

    return lines.join('\r\n') + '\r\n';
  }

  private computeFirstResponseHours(report: AnalyticsReportRecord): number | null {
    const createdMs = new Date(report.createdAt).getTime();
    if (Number.isNaN(createdMs)) return null;

    if (Array.isArray(report.history) && report.history.length > 0) {
      const firstValid = report.history
        .map((h) => new Date(h.at).getTime())
        .filter((t) => Number.isFinite(t) && t >= createdMs)
        .sort((a, b) => a - b)[0];
      if (firstValid !== undefined) {
        return (firstValid - createdMs) / 3_600_000;
      }
    }

    if (report.status !== 'pending' && report.updatedAt) {
      const updatedMs = new Date(report.updatedAt).getTime();
      if (Number.isFinite(updatedMs) && updatedMs >= createdMs) {
        return (updatedMs - createdMs) / 3_600_000;
      }
    }

    return null;
  }

  private formatTimestamp(value: Date | string | null | undefined): string {
    if (!value) return 'Unknown date';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return 'Unknown date';
    return d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  }

  private csvCell(value: string | number | null | undefined): string {
    let text = value === null || value === undefined ? '' : String(value);
    if (/^[=+\-@\t\r]/.test(text)) {
      text = `'${text}`;
    }
    if (/[",\r\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  }
}
