import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FoodRule } from './models/food-rule.entity';
import { FoodReport } from '../community/models/food-report.entity';
import { FoodProduct } from '../food-catalog/models/food-product.entity';
import { Ingredient } from '../food-catalog/models/ingredient.entity';
import { FoodAlert } from '../food-safety/models/food-alert.entity';
import { FoodBatch } from '../food-safety/models/food-batch.entity';
import { FoodSafetyDocument } from '../food-safety/models/food-safety-document.entity';
import { Notification } from '../personal-food/models/notification.entity';
import { HarmfulIntakeAlert } from '../diet/models/harmful-intake-alert.entity';
import { RuleManagementService } from './services/rule-management.service';
import { AnalyticsEngine } from './services/analytics.engine';
import { AnalyticsService } from './services/analytics.service';
import { AdminRulesController } from './controllers/admin-rules.controller';
import { AdminScoringController } from './controllers/admin-scoring.controller';
import { AnalyticsController } from './controllers/analytics.controller';
import { FoodCatalogModule } from '../food-catalog/food-catalog.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      FoodRule,
      FoodReport,
      FoodProduct,
      Ingredient,
      FoodAlert,
      FoodBatch,
      FoodSafetyDocument,
      Notification,
      HarmfulIntakeAlert,
    ]),
    FoodCatalogModule,
  ],
  controllers: [AdminRulesController, AdminScoringController, AnalyticsController],
  providers: [RuleManagementService, AnalyticsEngine, AnalyticsService],
  exports: [RuleManagementService, AnalyticsService],
})
export class AdminModule {}
