// Feature N2: Harmful-intake detection (Pure Domain Engine — Zero DB Dependencies)
import { Injectable } from '@nestjs/common';
import {
  HarmfulAlertSeverity,
  HarmfulIntakeAlert,
  HarmfulTriggerType,
} from '../models/harmful-intake-alert.entity';
import { IntakeLog } from '../models/intake-log.entity';
import { DailyIntakeSummary } from './intake-calculator.engine';

export interface IntakeAlertCandidate {
  userId: number;
  intakeLogId: number;
  productId: number | null;
  batchCode: string | null;
  foodName: string;
  triggerType: HarmfulTriggerType;
  severity: HarmfulAlertSeverity;
  triggerRule: string;
  reason: string;
  sourceRef: string;
  showMedicalHelp: boolean;
}

export interface RecallSignalInput {
  referenceCode: string;
  productId: number;
  batchCode?: string | null;
  alertType: 'recall' | 'advisory';
  severity: 'critical' | 'warning' | 'info';
  reason: string;
  affectedStartDate?: string | null;
  affectedEndDate?: string | null;
}

export interface BatchSignalInput {
  batchCode: string;
  expiryDate?: string | null;
  flaggedStatus: string;
  flagReason?: string | null;
}

export interface IngredientSignalInput {
  name: string;
  isAllergen: boolean;
  allergenType?: string | null;
}

export interface FormattedHarmfulAlert extends HarmfulIntakeAlert {
  triggerLabel: string;
  severityLabel: string;
  containerAccentClass: string;
  badgeClass: string;
  createdAtFormatted: string;
  acknowledgedAtFormatted: string | null;
}

const TRIGGER_LABELS: Record<HarmfulTriggerType, string> = {
  allergen_conflict: 'Allergen conflict (F16)',
  recall_alert: 'Product recall / advisory (F08)',
  batch_hazard: 'Batch expiry / flag (F07)',
  nutrient_threshold: 'Daily nutrient limit exceeded',
};

@Injectable()
export class HarmfulIntakeEngine {
  /**
   * Trigger 1: Detect allergen conflicts between logged food ingredients and user F16 profile.
   * Always sets showMedicalHelp = true.
   */
  evaluateAllergenConflicts(
    entry: IntakeLog,
    ingredients: IngredientSignalInput[],
    allergies: string[] | null | undefined,
  ): IntakeAlertCandidate[] {
    if (!Array.isArray(allergies) || allergies.length === 0 || !Array.isArray(ingredients)) {
      return [];
    }

    const candidates: IntakeAlertCandidate[] = [];
    const seen = new Set<string>();

    for (const rawAllergen of allergies) {
      const allergen = (rawAllergen || '').trim();
      if (!allergen) continue;
      const needle = allergen.toLowerCase();

      const matched = ingredients.find((ing) => {
        const ingName = (ing.name || '').toLowerCase();
        const tag = (ing.allergenType || '').toLowerCase();
        return tag.includes(needle) || ingName.includes(needle);
      });

      if (matched && !seen.has(needle)) {
        seen.add(needle);
        candidates.push({
          userId: entry.userId,
          intakeLogId: entry.id,
          productId: entry.productId,
          batchCode: entry.batchCode,
          foodName: entry.foodName,
          triggerType: 'allergen_conflict',
          severity: 'critical',
          triggerRule: `F16 Allergen Profile: ${allergen}`,
          reason: `Logged food "${entry.foodName}" lists "${matched.name}", which conflicts with your declared ${allergen} allergy. If you experience hives, swelling, dizziness, or breathing trouble, seek medical help immediately.`,
          sourceRef: `intake:${entry.id}:allergen:${needle}`,
          showMedicalHelp: true,
        });
      }
    }

    return candidates;
  }

  /**
   * Trigger 2: Check whether a logged entry matches an F08 recall or advisory.
   * Recalls and critical alerts always set showMedicalHelp = true.
   */
  evaluateRecallMatch(
    entry: IntakeLog,
    alert: RecallSignalInput,
  ): IntakeAlertCandidate | null {
    if (!entry.productId || entry.productId !== alert.productId) {
      return null;
    }

    const normalizedAlertBatch = alert.batchCode?.trim().toUpperCase() || null;
    const normalizedEntryBatch = entry.batchCode?.trim().toUpperCase() || null;

    if (normalizedAlertBatch) {
      if (!normalizedEntryBatch || normalizedEntryBatch !== normalizedAlertBatch) {
        return null;
      }
    } else if (alert.affectedStartDate || alert.affectedEndDate) {
      const eatenIso = new Date(entry.eatenAt).toISOString().slice(0, 10);
      if (alert.affectedStartDate && eatenIso < alert.affectedStartDate) return null;
      if (alert.affectedEndDate && eatenIso > alert.affectedEndDate) return null;
    }

    const isRecallOrCritical = alert.alertType === 'recall' || alert.severity === 'critical';
    const medicalNote = isRecallOrCritical
      ? ' Do not consume remaining units from this lot. If you feel unwell or notice allergic symptoms, seek medical help promptly.'
      : '';

    return {
      userId: entry.userId,
      intakeLogId: entry.id,
      productId: entry.productId,
      batchCode: normalizedEntryBatch,
      foodName: entry.foodName,
      triggerType: 'recall_alert',
      severity: alert.severity,
      triggerRule: `F08 ${alert.alertType === 'recall' ? 'Recall' : 'Advisory'}: ${alert.referenceCode}`,
      reason: `Matched ${alert.referenceCode}${normalizedAlertBatch ? ` (batch ${normalizedAlertBatch})` : ''}: ${alert.reason}.${medicalNote}`,
      sourceRef: `intake:${entry.id}:recall:${alert.referenceCode}`,
      showMedicalHelp: isRecallOrCritical,
    };
  }

  /**
   * Trigger 3: Check F07 batch expiry or recalled/suspicious status against consumption date.
   */
  evaluateBatchHazard(
    entry: IntakeLog,
    batch: BatchSignalInput | null | undefined,
  ): IntakeAlertCandidate | null {
    if (!batch) return null;

    const status = (batch.flaggedStatus || '').toLowerCase();
    const eatenIso = new Date(entry.eatenAt).toISOString().slice(0, 10);
    const expiryIso = batch.expiryDate ? String(batch.expiryDate).slice(0, 10) : null;

    if (status === 'recalled') {
      return {
        userId: entry.userId,
        intakeLogId: entry.id,
        productId: entry.productId,
        batchCode: batch.batchCode,
        foodName: entry.foodName,
        triggerType: 'batch_hazard',
        severity: 'critical',
        triggerRule: `F07 Recalled Batch: ${batch.batchCode}`,
        reason: `Batch ${batch.batchCode} is flagged as recalled${batch.flagReason ? `: ${batch.flagReason}` : '.'} Stop consuming this batch and seek medical help if you feel unwell.`,
        sourceRef: `intake:${entry.id}:batch:${batch.batchCode}:recalled`,
        showMedicalHelp: true,
      };
    }

    if (status === 'suspicious') {
      return {
        userId: entry.userId,
        intakeLogId: entry.id,
        productId: entry.productId,
        batchCode: batch.batchCode,
        foodName: entry.foodName,
        triggerType: 'batch_hazard',
        severity: 'warning',
        triggerRule: `F07 Suspicious Batch: ${batch.batchCode}`,
        reason: `Batch ${batch.batchCode} is flagged as suspicious${batch.flagReason ? `: ${batch.flagReason}` : '.'} Verify remaining packaging and contact a healthcare professional if you feel unwell.`,
        sourceRef: `intake:${entry.id}:batch:${batch.batchCode}:suspicious`,
        showMedicalHelp: true,
      };
    }

    if (expiryIso && eatenIso > expiryIso) {
      return {
        userId: entry.userId,
        intakeLogId: entry.id,
        productId: entry.productId,
        batchCode: batch.batchCode,
        foodName: entry.foodName,
        triggerType: 'batch_hazard',
        severity: 'warning',
        triggerRule: `F07 Expired Batch: ${batch.batchCode} (expired ${expiryIso})`,
        reason: `Logged consumption date (${eatenIso}) is past the expiry date (${expiryIso}) recorded for batch ${batch.batchCode}.`,
        sourceRef: `intake:${entry.id}:batch:${batch.batchCode}:expired`,
        showMedicalHelp: false,
      };
    }

    return null;
  }

  /**
   * Trigger 4: Check daily known nutrient totals against user thresholds (never counts unknown as 0).
   */
  evaluateDailyNutrientThresholds(
    dailySummary: DailyIntakeSummary,
    anchorEntry: IntakeLog,
    dateIso: string,
  ): IntakeAlertCandidate[] {
    const candidates: IntakeAlertCandidate[] = [];
    const maxKeys: Array<'caloriesKcal' | 'sugarsG' | 'sodiumMg' | 'saturatedFatG'> = [
      'caloriesKcal',
      'sugarsG',
      'sodiumMg',
      'saturatedFatG',
    ];

    for (const key of maxKeys) {
      const row = dailySummary.byKey[key];
      if (!row || row.totalKnown === null || row.target === null) continue;
      if (row.totalKnown > row.target) {
        candidates.push({
          userId: anchorEntry.userId,
          intakeLogId: anchorEntry.id,
          productId: anchorEntry.productId,
          batchCode: anchorEntry.batchCode,
          foodName: anchorEntry.foodName,
          triggerType: 'nutrient_threshold',
          severity: 'warning',
          triggerRule: `N2 Daily ${row.label} Limit: ${row.totalKnown} ${row.unit} > ${row.target} ${row.unit}`,
          reason: `Your logged intake on ${dateIso} reached ${row.totalKnown} ${row.unit} of ${row.label.toLowerCase()}, exceeding your target of ${row.target} ${row.unit}${row.hasUnknown ? ` (${row.unknownCount} entry values are unknown and not counted as zero).` : '.'}`,
          sourceRef: `daily:${anchorEntry.userId}:${dateIso}:threshold:${key}`,
          showMedicalHelp: false,
        });
      }
    }

    return candidates;
  }

  /**
   * Format a HarmfulIntakeAlert entity into pure presentation flags for Handlebars.
   */
  formatAlertForView(alert: HarmfulIntakeAlert): FormattedHarmfulAlert {
    const isCritical = alert.severity === 'critical';
    const isWarning = alert.severity === 'warning';

    let containerAccentClass = 'border-l-blue-700 dark:border-l-blue-500';
    let badgeClass =
      'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-800';
    if (alert.isAcknowledged) {
      containerAccentClass = 'border-l-emerald-700 dark:border-l-emerald-600';
    } else if (isCritical) {
      containerAccentClass = 'border-l-rose-700 dark:border-l-rose-600';
      badgeClass = 'bg-rose-700 text-white border-rose-800';
    } else if (isWarning) {
      containerAccentClass = 'border-l-amber-600 dark:border-l-amber-500';
      badgeClass =
        'bg-amber-100 dark:bg-amber-950/70 text-amber-900 dark:text-amber-300 border-amber-300 dark:border-amber-700';
    }

    const fmt = (val: Date | string | null | undefined) => {
      if (!val) return null;
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? null : d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
    };

    return {
      ...alert,
      triggerLabel: TRIGGER_LABELS[alert.triggerType] || alert.triggerType,
      severityLabel: isCritical ? 'Critical' : isWarning ? 'Warning' : 'Notice',
      containerAccentClass,
      badgeClass,
      createdAtFormatted: fmt(alert.createdAt) || 'Unknown time',
      acknowledgedAtFormatted: fmt(alert.acknowledgedAt),
    };
  }
}
