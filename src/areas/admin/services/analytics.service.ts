// Feature F10: Food safety analytics dashboard (Orchestrator Service)
import { Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { FoodReport } from '../../community/models/food-report.entity';
import { FoodProduct } from '../../food-catalog/models/food-product.entity';
import { Ingredient } from '../../food-catalog/models/ingredient.entity';
import { FoodAlert } from '../../food-safety/models/food-alert.entity';
import { FoodBatch } from '../../food-safety/models/food-batch.entity';
import { FoodSafetyDocument } from '../../food-safety/models/food-safety-document.entity';
import { Notification } from '../../personal-food/models/notification.entity';
import { HarmfulIntakeAlert } from '../../diet/models/harmful-intake-alert.entity';
import { AppCacheService } from '../../../common/cache/app-cache.service';
import { DOMAIN_EVENTS } from '../../../common/events/domain-events';
import { AnalyticsTab, QueryAnalyticsDto } from '../models/dto/query-analytics.dto';
import {
  AnalyticsEngine,
  AnalyticsProductRecord,
  DateRangeResult,
  DocumentComplianceSummary,
  FlaggedFoodRow,
  FlaggedIngredientRow,
  HarmfulIntakeProxySummary,
  RecallLogRow,
  RecallSummary,
  ReportSummary,
  ScoreSummary,
} from './analytics.engine';

export interface PaginatedAnalyticsList<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface AnalyticsSnapshotData {
  dateRange: DateRangeResult;
  selectedCategory: string;
  availableCategories: string[];
  reports: ReportSummary;
  scores: ScoreSummary;
  recalls: RecallSummary;
  documents: DocumentComplianceSummary;
  harmfulIntake: HarmfulIntakeProxySummary;
  flaggedFoodsAll: FlaggedFoodRow[];
  flaggedIngredientsAll: FlaggedIngredientRow[];
  recallLogAll: RecallLogRow[];
  generatedAtFormatted: string;
}

export interface AnalyticsDashboardViewData {
  dateRange: DateRangeResult;
  selectedCategory: string;
  availableCategories: string[];
  activeTab: AnalyticsTab;
  reports: ReportSummary;
  scores: ScoreSummary;
  recalls: RecallSummary;
  documents: DocumentComplianceSummary;
  harmfulIntake: HarmfulIntakeProxySummary;
  tabCounts: {
    foods: number;
    ingredients: number;
    recalls: number;
  };
  flaggedFoods: PaginatedAnalyticsList<FlaggedFoodRow>;
  flaggedIngredients: PaginatedAnalyticsList<FlaggedIngredientRow>;
  recallLog: PaginatedAnalyticsList<RecallLogRow>;
  generatedAtFormatted: string;
}

@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(FoodReport)
    private readonly reportRepo: Repository<FoodReport>,
    @InjectRepository(FoodProduct)
    private readonly productRepo: Repository<FoodProduct>,
    @InjectRepository(Ingredient)
    private readonly ingredientRepo: Repository<Ingredient>,
    @InjectRepository(FoodAlert)
    private readonly alertRepo: Repository<FoodAlert>,
    @InjectRepository(FoodBatch)
    private readonly batchRepo: Repository<FoodBatch>,
    @InjectRepository(FoodSafetyDocument)
    private readonly documentRepo: Repository<FoodSafetyDocument>,
    @InjectRepository(Notification)
    private readonly notificationRepo: Repository<Notification>,
    private readonly engine: AnalyticsEngine,
    @Optional()
    private readonly cache?: AppCacheService,
    @Optional()
    @InjectRepository(HarmfulIntakeAlert)
    private readonly harmfulAlertRepo?: Repository<HarmfulIntakeAlert>,
  ) {}

  /**
   * Build the full F10 analytics dashboard payload with parallel projected queries and tab pagination.
   */
  async getAnalyticsDashboard(
    query: QueryAnalyticsDto = {},
  ): Promise<AnalyticsDashboardViewData> {
    const activeTab: AnalyticsTab = query.tab || 'foods';
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(query.limit) || 10));

    const snapshot = await this.loadSnapshot(query.startDate, query.endDate, query.category);

    const emptyPage = <T>(): PaginatedAnalyticsList<T> => ({
      items: [],
      total: 0,
      page: 1,
      limit,
      totalPages: 1,
      hasNextPage: false,
      hasPrevPage: false,
    });

    return {
      dateRange: snapshot.dateRange,
      selectedCategory: snapshot.selectedCategory,
      availableCategories: snapshot.availableCategories,
      activeTab,
      reports: snapshot.reports,
      scores: snapshot.scores,
      recalls: snapshot.recalls,
      documents: snapshot.documents,
      harmfulIntake: snapshot.harmfulIntake,
      tabCounts: {
        foods: snapshot.flaggedFoodsAll.length,
        ingredients: snapshot.flaggedIngredientsAll.length,
        recalls: snapshot.recallLogAll.length,
      },
      flaggedFoods:
        activeTab === 'foods' ? this.paginate(snapshot.flaggedFoodsAll, page, limit) : emptyPage(),
      flaggedIngredients:
        activeTab === 'ingredients'
          ? this.paginate(snapshot.flaggedIngredientsAll, page, limit)
          : emptyPage(),
      recallLog:
        activeTab === 'recalls' ? this.paginate(snapshot.recallLogAll, page, limit) : emptyPage(),
      generatedAtFormatted: snapshot.generatedAtFormatted,
    };
  }

  /**
   * Build filtered RFC 4180 CSV export matching active date and category filters.
   */
  async exportCsv(query: QueryAnalyticsDto = {}): Promise<string> {
    const snapshot = await this.loadSnapshot(query.startDate, query.endDate, query.category);
    return this.engine.buildCsvExport({
      dateLabel: snapshot.dateRange.label,
      categoryLabel: snapshot.selectedCategory === 'all' ? 'All categories' : snapshot.selectedCategory,
      reports: snapshot.reports,
      scores: snapshot.scores,
      recalls: snapshot.recalls,
      documents: snapshot.documents,
      harmfulIntake: snapshot.harmfulIntake,
      flaggedFoods: snapshot.flaggedFoodsAll,
      flaggedIngredients: snapshot.flaggedIngredientsAll,
    });
  }

  @OnEvent(DOMAIN_EVENTS.PRODUCT_CHANGED)
  @OnEvent(DOMAIN_EVENTS.PRODUCT_DELETED)
  @OnEvent(DOMAIN_EVENTS.REPORT_CHANGED)
  @OnEvent(DOMAIN_EVENTS.REPORT_CONFIRMED)
  @OnEvent(DOMAIN_EVENTS.RECALL_CHANGED)
  @OnEvent(DOMAIN_EVENTS.SCORING_CHANGED)
  @OnEvent(DOMAIN_EVENTS.DOCUMENT_CHANGED)
  @OnEvent(DOMAIN_EVENTS.RULES_CHANGED)
  handleAnalyticsInvalidation(): void {
    if (this.cache && typeof this.cache.delByPrefix === 'function') {
      void this.cache.delByPrefix('admin:analytics:');
    }
  }

  private async loadSnapshot(
    startDate?: string,
    endDate?: string,
    category?: string,
  ): Promise<AnalyticsSnapshotData> {
    const dateRange = this.engine.resolveDateRange(startDate, endDate);
    const normalizedCategory =
      category && category.trim() && category.trim().toLowerCase() !== 'all'
        ? category.trim()
        : 'all';

    const cacheKey = `admin:analytics:${dateRange.startStr || 'any'}:${dateRange.endStr || 'any'}:${normalizedCategory.toLowerCase()}`;

    const compute = async (): Promise<AnalyticsSnapshotData> => {
      const [products, reports, alerts, batches, documents, notifications, flaggedIngredients, realHarmfulAlerts] =
        await Promise.all([
          this.productRepo.find({
            select: ['id', 'name', 'brand', 'category', 'barcode', 'status', 'qualityScore'],
            order: { name: 'ASC' },
          }),
          this.reportRepo.find({
            select: [
              'id',
              'productId',
              'category',
              'status',
              'batchCode',
              'referenceNumber',
              'history',
              'createdAt',
              'updatedAt',
            ],
            order: { createdAt: 'DESC' },
          }),
          this.alertRepo.find({
            select: [
              'id',
              'referenceCode',
              'productId',
              'productName',
              'productBrand',
              'batchCode',
              'alertType',
              'severity',
              'status',
              'title',
              'issuedAt',
              'closedAt',
              'watchersNotifiedCount',
            ],
            order: { issuedAt: 'DESC' },
          }),
          this.batchRepo.find({
            select: [
              'id',
              'batchCode',
              'productId',
              'productName',
              'flaggedStatus',
              'flaggedAt',
              'createdAt',
            ],
          }),
          this.documentRepo.find({
            select: ['id', 'status', 'expiryDate', 'createdAt', 'reviewDate'],
          }),
          this.notificationRepo.find({
            where: { type: 'recall_alert' },
            select: ['id', 'type', 'severity', 'createdAt'],
          }),
          this.fetchFlaggedIngredients(normalizedCategory),
          this.harmfulAlertRepo
            ? this.harmfulAlertRepo.find({
                select: ['id', 'productId', 'severity', 'isAcknowledged', 'createdAt'],
              })
            : Promise.resolve(null),
        ]);

      const availableCategories = Array.from(
        new Set(products.map((p) => p.category).filter(Boolean)),
      ).sort((a, b) => a.localeCompare(b));

      const scopedProducts =
        normalizedCategory === 'all'
          ? products
          : products.filter(
              (p) => (p.category || '').toLowerCase() === normalizedCategory.toLowerCase(),
            );

      const productMap = new Map<number, AnalyticsProductRecord>(
        scopedProducts.map((p) => [p.id, p]),
      );

      const scopedReports = reports.filter(
        (r) =>
          (normalizedCategory === 'all' || productMap.has(r.productId)) &&
          this.engine.isWithinRange(r.createdAt, dateRange),
      );

      const scopedAlerts = alerts.filter(
        (a) =>
          (normalizedCategory === 'all' || productMap.has(a.productId)) &&
          this.engine.isWithinRange(a.issuedAt, dateRange),
      );

      const scopedBatches = batches.filter(
        (b) =>
          (b.flaggedStatus === 'recalled' || b.flaggedStatus === 'suspicious') &&
          (normalizedCategory === 'all' || (b.productId ? productMap.has(b.productId) : false)) &&
          this.engine.isWithinRange(b.flaggedAt || b.createdAt, dateRange),
      );

      const scopedDocuments = documents.filter((d) =>
        this.engine.isWithinRange(d.createdAt, dateRange),
      );

      const scopedNotifications = notifications.filter((n) =>
        this.engine.isWithinRange(n.createdAt, dateRange),
      );

      const allProductMap =
        normalizedCategory === 'all'
          ? productMap
          : new Map<number, AnalyticsProductRecord>(scopedProducts.map((p) => [p.id, p]));

      const scopedRealHarmfulAlerts = realHarmfulAlerts
        ? realHarmfulAlerts.filter(
            (h) =>
              (normalizedCategory === 'all' ||
                (h.productId ? productMap.has(h.productId) : false)) &&
              this.engine.isWithinRange(h.createdAt, dateRange),
          )
        : null;

      return {
        dateRange,
        selectedCategory: normalizedCategory,
        availableCategories,
        reports: this.engine.summarizeReports(scopedReports),
        scores: this.engine.computeScoreDistribution(scopedProducts),
        recalls: this.engine.summarizeRecalls(scopedAlerts),
        documents: this.engine.summarizeDocuments(scopedDocuments),
        harmfulIntake: scopedRealHarmfulAlerts
          ? this.engine.summarizeRealHarmfulIntakeAlerts(scopedRealHarmfulAlerts)
          : this.engine.summarizeHarmfulIntakeAlerts(scopedNotifications),
        flaggedFoodsAll: this.engine.buildTopFlaggedFoods(
          scopedReports,
          scopedAlerts,
          scopedBatches,
          allProductMap,
        ),
        flaggedIngredientsAll: this.engine.buildTopFlaggedIngredients(flaggedIngredients),
        recallLogAll: this.engine.formatRecallLog(scopedAlerts),
        generatedAtFormatted: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
      };
    };

    if (this.cache) {
      return this.cache.getOrSet(cacheKey, 2 * 60_000, compute);
    }
    return compute();
  }

  private async fetchFlaggedIngredients(normalizedCategory: string) {
    if (typeof this.ingredientRepo.createQueryBuilder === 'function') {
      try {
        const qb = this.ingredientRepo
          .createQueryBuilder('ing')
          .leftJoin('ing.product', 'product')
          .select([
            'ing.id',
            'ing.name',
            'ing.isAllergen',
            'ing.allergenType',
            'ing.additiveCode',
            'ing.hazardLevel',
            'ing.analysisStatus',
            'product.id',
            'product.category',
          ])
          .where('(ing.hazardLevel IN (:...levels) OR ing.isAllergen = :isAllergen)', {
            levels: ['warning', 'caution'],
            isAllergen: true,
          });

        if (normalizedCategory !== 'all') {
          qb.andWhere('LOWER(product.category) = :cat', {
            cat: normalizedCategory.toLowerCase(),
          });
        }

        const rows = await qb.getMany();
        if (Array.isArray(rows)) return rows;
      } catch {
        // Fallback for unit-test mocks without QueryBuilder support
      }
    }

    const fallback = await this.ingredientRepo.find({
      relations: ['product'],
      select: ['id', 'name', 'isAllergen', 'allergenType', 'additiveCode', 'hazardLevel', 'analysisStatus'],
    });
    if (normalizedCategory === 'all') return fallback;
    return fallback.filter(
      (i) => (i.product?.category || '').toLowerCase() === normalizedCategory.toLowerCase(),
    );
  }

  private paginate<T>(items: T[], page: number, limit: number): PaginatedAnalyticsList<T> {
    const total = items.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * limit;
    return {
      items: items.slice(start, start + limit),
      total,
      page: safePage,
      limit,
      totalPages,
      hasNextPage: safePage < totalPages,
      hasPrevPage: safePage > 1,
    };
  }
}
