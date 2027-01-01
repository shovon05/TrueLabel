// Feature N1: Food intake log (Orchestrator Service)
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { IntakeLog } from '../models/intake-log.entity';
import { FoodProduct } from '../../food-catalog/models/food-product.entity';
import { NutritionFact } from '../../food-catalog/models/nutrition-fact.entity';
import { PreferenceProfile } from '../../personal-food/models/preference-profile.entity';
import {
  CreateIntakeLogDto,
  QueryIntakeLogsDto,
  UpdateIntakeLogDto,
} from '../models/dto/intake-log.dto';
import {
  DailyIntakeSummary,
  FormattedIntakeEntry,
  IntakeCalculatorEngine,
} from './intake-calculator.engine';
import { HarmfulIntakeService } from './harmful-intake.service';
import { FormattedHarmfulAlert } from './harmful-intake.engine';

export interface IntakeDashboardResult {
  dateIso: string;
  entries: FormattedIntakeEntry[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
  dailySummary: DailyIntakeSummary;
  alertsPreview: {
    activeCount: number;
    criticalCount: number;
    topAlerts: FormattedHarmfulAlert[];
  };
  selectableProducts: Array<Pick<FoodProduct, 'id' | 'name' | 'brand' | 'servingSize' | 'servingUnit'>>;
  hasProfileTargets: boolean;
}

@Injectable()
export class IntakeService {
  constructor(
    @InjectRepository(IntakeLog)
    private readonly intakeRepo: Repository<IntakeLog>,
    @InjectRepository(FoodProduct)
    private readonly productRepo: Repository<FoodProduct>,
    private readonly calcEngine: IntakeCalculatorEngine,
    private readonly harmfulIntakeService: HarmfulIntakeService,
    @Optional()
    @InjectRepository(NutritionFact)
    private readonly nutritionRepo?: Repository<NutritionFact>,
    @Optional()
    @InjectRepository(PreferenceProfile)
    private readonly profileRepo?: Repository<PreferenceProfile>,
  ) {}

  /**
   * Create a catalog or manual intake log entry and evaluate N2 harmful-intake triggers.
   */
  async createEntry(
    userId: number,
    dto: CreateIntakeLogDto,
  ): Promise<{ entry: FormattedIntakeEntry; alertsTriggered: number }> {
    let productId: number | null = null;
    let foodName = '';
    let brand: string | null = dto.brand || null;
    let nutrients = this.calcEngine.normalizeManualNutrients(dto);

    if (dto.entryType === 'catalog') {
      if (!dto.productId) {
        throw new BadRequestException('Select a catalog food product to log.');
      }

      const [product, facts] = await Promise.all([
        this.productRepo.findOne({
          where: { id: dto.productId },
          select: ['id', 'name', 'brand'],
        }),
        this.nutritionRepo
          ? this.nutritionRepo.find({
              where: { product: { id: dto.productId } },
              select: ['id', 'nutrient', 'amountPer100g', 'unit'],
            })
          : Promise.resolve([]),
      ]);

      if (!product) {
        throw new NotFoundException(`Catalog food product #${dto.productId} was not found.`);
      }

      productId = product.id;
      foodName = product.name;
      brand = product.brand || null;
      nutrients = this.calcEngine.scaleCatalogNutrients(facts, dto.portionGrams);
    } else {
      const cleanName = dto.foodName?.trim();
      if (!cleanName || cleanName.length < 2) {
        throw new BadRequestException('Enter a food name (at least 2 characters) for manual entries.');
      }
      foodName = cleanName;
    }

    const eatenAt = this.calcEngine.parseEatenAt(dto.eatenAt);
    const entity = this.intakeRepo.create({
      userId,
      productId,
      entryType: dto.entryType,
      foodName,
      brand,
      batchCode: this.calcEngine.normalizeBatchCode(dto.batchCode),
      mealSlot: dto.mealSlot,
      portionGrams: Number(dto.portionGrams),
      eatenAt,
      ...nutrients,
      notes: dto.notes?.trim() || null,
    });

    const saved = await this.intakeRepo.save(entity);
    const alerts = await this.harmfulIntakeService.evaluateEntryOnWrite(saved, userId);

    return {
      entry: this.calcEngine.formatEntryForView(saved),
      alertsTriggered: alerts.length,
    };
  }

  /**
   * Fetch a single entry strictly owned by the requesting user (privacy invariant).
   */
  async getEntryForOwner(userId: number, id: number): Promise<FormattedIntakeEntry> {
    const entry = await this.intakeRepo.findOne({ where: { id } });
    if (!entry) {
      throw new NotFoundException(`Intake log entry #${id} was not found.`);
    }
    if (entry.userId !== userId) {
      throw new ForbiddenException('You can only view and edit your own intake log entries.');
    }
    return this.calcEngine.formatEntryForView(entry);
  }

  /**
   * Edit an existing intake entry (owner-only), re-scale catalog nutrients, and re-run N2 checks.
   */
  async updateEntry(
    userId: number,
    id: number,
    dto: UpdateIntakeLogDto,
  ): Promise<{ entry: FormattedIntakeEntry; alertsTriggered: number }> {
    const entry = await this.intakeRepo.findOne({ where: { id } });
    if (!entry) {
      throw new NotFoundException(`Intake log entry #${id} was not found.`);
    }
    if (entry.userId !== userId) {
      throw new ForbiddenException('You can only edit your own intake log entries.');
    }

    entry.mealSlot = dto.mealSlot;
    entry.portionGrams = Number(dto.portionGrams);
    entry.batchCode = this.calcEngine.normalizeBatchCode(dto.batchCode);
    entry.eatenAt = this.calcEngine.parseEatenAt(dto.eatenAt, entry.eatenAt);
    entry.notes = dto.notes?.trim() || null;

    if (entry.entryType === 'catalog' && entry.productId && this.nutritionRepo) {
      const facts = await this.nutritionRepo.find({
        where: { product: { id: entry.productId } },
        select: ['id', 'nutrient', 'amountPer100g', 'unit'],
      });
      const scaled = this.calcEngine.scaleCatalogNutrients(facts, entry.portionGrams);
      entry.caloriesKcal = scaled.caloriesKcal;
      entry.sugarsG = scaled.sugarsG;
      entry.sodiumMg = scaled.sodiumMg;
      entry.saturatedFatG = scaled.saturatedFatG;
      entry.proteinG = scaled.proteinG;
      entry.fiberG = scaled.fiberG;
    } else if (entry.entryType === 'manual') {
      if (dto.foodName?.trim()) entry.foodName = dto.foodName.trim();
      entry.brand = dto.brand?.trim() || null;
      const manual = this.calcEngine.normalizeManualNutrients(dto);
      entry.caloriesKcal = manual.caloriesKcal;
      entry.sugarsG = manual.sugarsG;
      entry.sodiumMg = manual.sodiumMg;
      entry.saturatedFatG = manual.saturatedFatG;
      entry.proteinG = manual.proteinG;
      entry.fiberG = manual.fiberG;
    }

    const saved = await this.intakeRepo.save(entry);
    const alerts = await this.harmfulIntakeService.evaluateEntryOnWrite(saved, userId);

    return {
      entry: this.calcEngine.formatEntryForView(saved),
      alertsTriggered: alerts.length,
    };
  }

  /**
   * Delete an entry strictly owned by the requesting user.
   */
  async deleteEntry(userId: number, id: number): Promise<void> {
    const entry = await this.intakeRepo.findOne({ where: { id }, select: ['id', 'userId'] });
    if (!entry) {
      throw new NotFoundException(`Intake log entry #${id} was not found.`);
    }
    if (entry.userId !== userId) {
      throw new ForbiddenException('You can only delete your own intake log entries.');
    }
    await this.intakeRepo.remove(entry);
  }

  /**
   * Retrieve paginated daily intake entries, honest daily summary (unknown != 0), and active N2 alerts preview.
   */
  async getDailyDashboard(
    userId: number,
    query: QueryIntakeLogsDto = {},
  ): Promise<IntakeDashboardResult> {
    const day = this.calcEngine.resolveDayBounds(query.date);
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(50, Number(query.limit) || 10));
    const skip = (page - 1) * limit;

    const [[pageRows, total], allDayNutrients, profile, alertsPreview, selectableProducts] =
      await Promise.all([
        this.intakeRepo.findAndCount({
          where: { userId, eatenAt: Between(day.start, day.end) },
          order: { eatenAt: 'DESC', id: 'DESC' },
          skip,
          take: limit,
        }),
        this.intakeRepo.find({
          where: { userId, eatenAt: Between(day.start, day.end) },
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
        this.profileRepo ? this.profileRepo.findOne({ where: { userId } }) : Promise.resolve(null),
        this.harmfulIntakeService.getActivePreviewForUser(userId),
        this.productRepo.find({
          where: { status: 'active' },
          select: ['id', 'name', 'brand', 'servingSize', 'servingUnit'],
          order: { name: 'ASC' },
          take: 150,
        }),
      ]);

    const dailySummary = this.calcEngine.computeDailySummary(allDayNutrients, profile);
    const totalPages = Math.ceil(total / limit) || 1;

    const hasProfileTargets = Boolean(
      profile &&
        (profile.calorieGoal ||
          profile.maxSugarPerServing ||
          profile.maxSodiumPerServing ||
          profile.maxSaturatedFatPerServing ||
          profile.minProteinPerServing ||
          profile.minFiberPerServing),
    );

    return {
      dateIso: day.dateIso,
      entries: pageRows.map((row) => this.calcEngine.formatEntryForView(row)),
      total,
      page,
      limit,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
      dailySummary,
      alertsPreview,
      selectableProducts,
      hasProfileTargets,
    };
  }
}
