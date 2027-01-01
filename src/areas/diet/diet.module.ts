// Features N1, N2 & N4: Diet, Food Intake Log, and Harmful-Intake Detection Area Module
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DietTemplate } from './models/diet-template.entity';
import { DietPlan } from './models/diet-plan.entity';
import { DietPlanItem } from './models/diet-plan-item.entity';
import { IntakeLog } from './models/intake-log.entity';
import { HarmfulIntakeAlert } from './models/harmful-intake-alert.entity';
import { FoodProduct } from '../food-catalog/models/food-product.entity';
import { Ingredient } from '../food-catalog/models/ingredient.entity';
import { NutritionFact } from '../food-catalog/models/nutrition-fact.entity';
import { FoodBatch } from '../food-safety/models/food-batch.entity';
import { FoodAlert } from '../food-safety/models/food-alert.entity';
import { PreferenceProfile } from '../personal-food/models/preference-profile.entity';
import { Notification } from '../personal-food/models/notification.entity';
import { PersonalFoodModule } from '../personal-food/personal-food.module';
import { DietGeneratorEngine } from './services/diet-generator.engine';
import { DietPlanService } from './services/diet-plan.service';
import { DietPlanController } from './controllers/diet-plan.controller';
import { IntakeCalculatorEngine } from './services/intake-calculator.engine';
import { HarmfulIntakeEngine } from './services/harmful-intake.engine';
import { HarmfulIntakeService } from './services/harmful-intake.service';
import { IntakeService } from './services/intake.service';
import { IntakeController } from './controllers/intake.controller';
import { RecoveryDietEngine } from './services/recovery-diet.engine';
import { RecoveryDietService } from './services/recovery-diet.service';
import { RecoveryDietController } from './controllers/recovery-diet.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DietTemplate,
      DietPlan,
      DietPlanItem,
      IntakeLog,
      HarmfulIntakeAlert,
      FoodProduct,
      Ingredient,
      NutritionFact,
      FoodBatch,
      FoodAlert,
      PreferenceProfile,
      Notification,
    ]),
    PersonalFoodModule,
  ],
  controllers: [DietPlanController, RecoveryDietController, IntakeController],
  providers: [
    DietGeneratorEngine,
    DietPlanService,
    RecoveryDietEngine,
    RecoveryDietService,
    IntakeCalculatorEngine,
    HarmfulIntakeEngine,
    HarmfulIntakeService,
    IntakeService,
  ],
  exports: [
    DietGeneratorEngine,
    DietPlanService,
    RecoveryDietEngine,
    RecoveryDietService,
    IntakeCalculatorEngine,
    HarmfulIntakeEngine,
    HarmfulIntakeService,
    IntakeService,
  ],
})
export class DietModule {}
