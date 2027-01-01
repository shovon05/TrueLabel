// Feature N2: Harmful-intake detection (Orchestrator Service + F08 Retroactive Recall Listener)
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { OnEvent } from '@nestjs/event-emitter';
import { IntakeLog } from '../models/intake-log.entity';
import { HarmfulIntakeAlert } from '../models/harmful-intake-alert.entity';
import { Ingredient } from '../../food-catalog/models/ingredient.entity';
import { FoodBatch } from '../../food-safety/models/food-batch.entity';
import { FoodAlert } from '../../food-safety/models/food-alert.entity';
import { PreferenceProfile } from '../../personal-food/models/preference-profile.entity';
import { Notification } from '../../personal-food/models/notification.entity';
import { DOMAIN_EVENTS, RecallChangedEvent } from '../../../common/events/domain-events';
import { QueryHarmfulAlertsDto } from '../models/dto/intake-log.dto';
import { IntakeCalculatorEngine } from './intake-calculator.engine';
import {
  FormattedHarmfulAlert,
  HarmfulIntakeEngine,
  IntakeAlertCandidate,
} from './harmful-intake.engine';

export interface PaginatedHarmfulAlertsResult {
  items: FormattedHarmfulAlert[];
  total: number;
  activeCount: number;
  criticalActiveCount: number;
  acknowledgedCount: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

@Injectable()
export class HarmfulIntakeService {
  private readonly logger = new Logger(HarmfulIntakeService.name);

  constructor(
    @InjectRepository(HarmfulIntakeAlert)
    private readonly harmfulAlertRepo: Repository<HarmfulIntakeAlert>,
    @InjectRepository(IntakeLog)
    private readonly intakeRepo: Repository<IntakeLog>,
    private readonly harmfulEngine: HarmfulIntakeEngine,
    private readonly calcEngine: IntakeCalculatorEngine,
    @Optional()
    @InjectRepository(Ingredient)
    private readonly ingredientRepo?: Repository<Ingredient>,
    @Optional()
    @InjectRepository(FoodBatch)
    private readonly batchRepo?: Repository<FoodBatch>,
    @Optional()
    @InjectRepository(FoodAlert)
    private readonly foodAlertRepo?: Repository<FoodAlert>,
    @Optional()
    @InjectRepository(PreferenceProfile)
    private readonly profileRepo?: Repository<PreferenceProfile>,
    @Optional()
    @InjectRepository(Notification)
    private readonly notificationRepo?: Repository<Notification>,
  ) {}

  /**
   * Evaluate all 4 N2 triggers immediately when a user logs or updates an intake entry.
   */
  async evaluateEntryOnWrite(entry: IntakeLog, userId: number): Promise<HarmfulIntakeAlert[]> {
    const day = this.calcEngine.resolveDayBounds(
      new Date(entry.eatenAt).toISOString().slice(0, 10),
    );

    const [profile, ingredients, matchedBatch, openRecalls, dayEntries] = await Promise.all([
      this.profileRepo
        ? this.profileRepo.findOne({ where: { userId } })
        : Promise.resolve(null),
      entry.productId && this.ingredientRepo
        ? this.ingredientRepo.find({
            where: { product: { id: entry.productId } },
            select: ['id', 'name', 'isAllergen', 'allergenType'],
          })
        : Promise.resolve([]),
      entry.batchCode && this.batchRepo
        ? this.batchRepo.findOne({
            where: { batchCode: entry.batchCode },
            select: ['id', 'batchCode', 'expiryDate', 'flaggedStatus', 'flagReason'],
          })
        : Promise.resolve(null),
      entry.productId && this.foodAlertRepo
        ? this.foodAlertRepo.find({
            where: { productId: entry.productId, status: 'open' },
            select: [
              'id',
              'referenceCode',
              'productId',
              'batchCode',
              'alertType',
              'severity',
              'reason',
              'affectedStartDate',
              'affectedEndDate',
            ],
          })
        : Promise.resolve([]),
      this.intakeRepo.find({
        where: {
          userId,
          eatenAt: Between(day.start, day.end),
        },
        select: [
          'id',
          'caloriesKcal',
          'sugarsG',
          'sodiumMg',
          'saturatedFatG',
          'proteinG',
          'fiberG',
        ],
      }),
    ]);

    const candidates: IntakeAlertCandidate[] = [];

    // Trigger 1: F16 allergen profile conflicts
    candidates.push(
      ...this.harmfulEngine.evaluateAllergenConflicts(
        entry,
        ingredients,
        profile?.allergies || [],
      ),
    );

    // Trigger 2: Open F08 recalls/advisories
    for (const recall of openRecalls) {
      const hit = this.harmfulEngine.evaluateRecallMatch(entry, recall);
      if (hit) candidates.push(hit);
    }

    // Trigger 3: F07 batch expiry / recalled / suspicious flag
    const batchHit = this.harmfulEngine.evaluateBatchHazard(entry, matchedBatch);
    if (batchHit) candidates.push(batchHit);

    // Trigger 4: N2 daily nutrient thresholds (never counts unknown as zero)
    const dailySummary = this.calcEngine.computeDailySummary(dayEntries, profile);
    candidates.push(
      ...this.harmfulEngine.evaluateDailyNutrientThresholds(dailySummary, entry, day.dateIso),
    );

    return this.persistCandidates(candidates, true);
  }

  /**
   * Retroactive intake scan triggered automatically whenever F08 issues an open recall or advisory.
   */
  @OnEvent(DOMAIN_EVENTS.RECALL_CHANGED)
  async handleRecallChanged(event: RecallChangedEvent): Promise<number> {
    if (event.action !== 'issued' || event.status !== 'open') {
      return 0;
    }

    try {
      const logs = await this.intakeRepo.find({
        where: { productId: event.productId },
        select: ['id', 'userId', 'productId', 'foodName', 'batchCode', 'eatenAt'],
      });

      const candidates: IntakeAlertCandidate[] = [];
      for (const entry of logs) {
        const hit = this.harmfulEngine.evaluateRecallMatch(entry, {
          referenceCode: event.referenceCode,
          productId: event.productId,
          batchCode: event.batchCode,
          alertType: event.alertType,
          severity: event.severity,
          reason: event.reason,
          affectedStartDate: event.affectedStartDate,
          affectedEndDate: event.affectedEndDate,
        });
        if (hit) candidates.push(hit);
      }

      const saved = await this.persistCandidates(candidates, true);
      if (saved.length > 0) {
        this.logger.log(
          `N2 retroactive recall scan for ${event.referenceCode}: created ${saved.length} harmful-intake alert(s).`,
        );
      }
      return saved.length;
    } catch (err: any) {
      this.logger.warn(`N2 retroactive recall scan failed for ${event.referenceCode}: ${err?.message}`);
      return 0;
    }
  }

  /**
   * Owner-only DB-paginated harmful-intake alerts list with status counts.
   */
  async getUserAlertsPaginated(
    userId: number,
    query: QueryHarmfulAlertsDto = {},
  ): Promise<PaginatedHarmfulAlertsResult> {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const qb = this.harmfulAlertRepo
      .createQueryBuilder('alert')
      .where('alert.userId = :userId', { userId });

    if (query.status === 'active') {
      qb.andWhere('alert.isAcknowledged = :ack', { ack: false });
    } else if (query.status === 'acknowledged') {
      qb.andWhere('alert.isAcknowledged = :ack', { ack: true });
    }

    if (query.triggerType && query.triggerType !== 'all') {
      qb.andWhere('alert.triggerType = :triggerType', { triggerType: query.triggerType });
    }

    qb.orderBy('alert.isAcknowledged', 'ASC')
      .addOrderBy('alert.createdAt', 'DESC')
      .addOrderBy('alert.id', 'DESC')
      .skip(skip)
      .take(limit);

    const [[rows, total], activeCount, criticalActiveCount, acknowledgedCount] = await Promise.all([
      qb.getManyAndCount(),
      this.harmfulAlertRepo.count({ where: { userId, isAcknowledged: false } }),
      this.harmfulAlertRepo.count({
        where: { userId, isAcknowledged: false, severity: 'critical' },
      }),
      this.harmfulAlertRepo.count({ where: { userId, isAcknowledged: true } }),
    ]);

    const totalPages = Math.ceil(total / limit) || 1;
    return {
      items: rows.map((row) => this.harmfulEngine.formatAlertForView(row)),
      total,
      activeCount,
      criticalActiveCount,
      acknowledgedCount,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    };
  }

  /**
   * Acknowledge an alert (strictly owner-only).
   */
  async acknowledgeAlert(userId: number, alertId: number): Promise<FormattedHarmfulAlert> {
    const alert = await this.harmfulAlertRepo.findOne({ where: { id: alertId } });
    if (!alert) {
      throw new NotFoundException(`Harmful-intake alert #${alertId} was not found.`);
    }
    if (alert.userId !== userId) {
      throw new ForbiddenException('You can only acknowledge your own harmful-intake alerts.');
    }

    if (!alert.isAcknowledged) {
      alert.isAcknowledged = true;
      alert.acknowledgedAt = new Date();
      await this.harmfulAlertRepo.save(alert);
    }

    return this.harmfulEngine.formatAlertForView(alert);
  }

  /**
   * Lightweight unread/active counter for intake log banner.
   */
  async getActivePreviewForUser(
    userId: number,
  ): Promise<{ activeCount: number; criticalCount: number; topAlerts: FormattedHarmfulAlert[] }> {
    const [activeCount, criticalCount, rows] = await Promise.all([
      this.harmfulAlertRepo.count({ where: { userId, isAcknowledged: false } }),
      this.harmfulAlertRepo.count({
        where: { userId, isAcknowledged: false, severity: 'critical' },
      }),
      this.harmfulAlertRepo.find({
        where: { userId, isAcknowledged: false },
        order: { createdAt: 'DESC' },
        take: 3,
      }),
    ]);

    return {
      activeCount,
      criticalCount,
      topAlerts: rows.map((r) => this.harmfulEngine.formatAlertForView(r)),
    };
  }

  private async persistCandidates(
    candidates: IntakeAlertCandidate[],
    sendNotification: boolean,
  ): Promise<HarmfulIntakeAlert[]> {
    const created: HarmfulIntakeAlert[] = [];

    for (const c of candidates) {
      const existing = await this.harmfulAlertRepo.findOne({
        where: { userId: c.userId, sourceRef: c.sourceRef },
        select: ['id'],
      });
      if (existing) continue;

      const entity = this.harmfulAlertRepo.create({
        userId: c.userId,
        intakeLogId: c.intakeLogId,
        productId: c.productId,
        batchCode: c.batchCode,
        foodName: c.foodName,
        triggerType: c.triggerType,
        severity: c.severity,
        triggerRule: c.triggerRule,
        reason: c.reason,
        sourceRef: c.sourceRef,
        showMedicalHelp: c.showMedicalHelp,
        isAcknowledged: false,
        acknowledgedAt: null,
      });
      const saved = await this.harmfulAlertRepo.save(entity);
      created.push(saved);

      if (sendNotification && this.notificationRepo) {
        try {
          await this.notificationRepo.save(
            this.notificationRepo.create({
              userId: c.userId,
              productId: c.productId,
              type: 'recall_alert',
              severity: c.severity,
              title: c.showMedicalHelp
                ? `Safety alert for logged food: ${c.foodName}`
                : `Intake threshold notice: ${c.foodName}`,
              message: `${c.triggerRule}. ${c.reason}`,
              linkUrl: '/diet/alerts',
              isRead: false,
              sourceRef: c.sourceRef,
            }),
          );
        } catch {
          // Non-blocking notification write
        }
      }
    }

    return created;
  }
}
