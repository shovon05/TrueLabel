// Feature N1: Food intake log
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { FoodProduct } from '../../food-catalog/models/food-product.entity';

export type IntakeEntryType = 'catalog' | 'manual';
export type IntakeMealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';

@Entity('intake_logs')
export class IntakeLog {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  userId: number;

  @Index()
  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @ManyToOne(() => FoodProduct, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'productId' })
  product?: FoodProduct | null;

  @Column({ type: 'varchar', length: 20, default: 'catalog' })
  entryType: IntakeEntryType;

  @Column({ length: 200 })
  foodName: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  brand: string | null;

  @Index()
  @Column({ type: 'varchar', length: 80, nullable: true })
  batchCode: string | null;

  @Column({ type: 'varchar', length: 20, default: 'snack' })
  mealSlot: IntakeMealSlot;

  @Column({ type: 'float' })
  portionGrams: number;

  // Date column intentionally omits explicit postgres-only 'timestamp' type for sql.js compatibility
  @Index()
  @Column()
  eatenAt: Date;

  // Feature N1: Nullable nutrients so unknown values stay NULL ("unknown") and are NEVER counted as 0
  @Column({ type: 'float', nullable: true })
  caloriesKcal: number | null;

  @Column({ type: 'float', nullable: true })
  sugarsG: number | null;

  @Column({ type: 'float', nullable: true })
  sodiumMg: number | null;

  @Column({ type: 'float', nullable: true })
  saturatedFatG: number | null;

  @Column({ type: 'float', nullable: true })
  proteinG: number | null;

  @Column({ type: 'float', nullable: true })
  fiberG: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
