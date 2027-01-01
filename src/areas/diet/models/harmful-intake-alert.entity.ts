// Feature N2: Harmful-intake detection
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { IntakeLog } from './intake-log.entity';

export type HarmfulTriggerType =
  | 'allergen_conflict'
  | 'recall_alert'
  | 'batch_hazard'
  | 'nutrient_threshold';

export type HarmfulAlertSeverity = 'critical' | 'warning' | 'info';

@Entity('harmful_intake_alerts')
export class HarmfulIntakeAlert {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @Column({ type: 'int' })
  userId: number;

  @Index()
  @Column({ type: 'int' })
  intakeLogId: number;

  @ManyToOne(() => IntakeLog, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'intakeLogId' })
  intakeLog?: IntakeLog;

  @Index()
  @Column({ type: 'int', nullable: true })
  productId: number | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  batchCode: string | null;

  @Column({ length: 200 })
  foodName: string;

  @Index()
  @Column({ type: 'varchar', length: 30 })
  triggerType: HarmfulTriggerType;

  @Index()
  @Column({ type: 'varchar', length: 20, default: 'warning' })
  severity: HarmfulAlertSeverity;

  @Column({ length: 200 })
  triggerRule: string;

  @Column({ type: 'text' })
  reason: string;

  @Index()
  @Column({ length: 180 })
  sourceRef: string;

  @Column({ default: false })
  showMedicalHelp: boolean;

  @Index()
  @Column({ default: false })
  isAcknowledged: boolean;

  @Column({ nullable: true })
  acknowledgedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
