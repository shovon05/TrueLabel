-- Features N1 & N2: Food intake logs and harmful-intake alerts (PostgreSQL idempotent migration)

CREATE TABLE IF NOT EXISTS intake_logs (
  id SERIAL PRIMARY KEY,
  "userId" INT NOT NULL,
  "productId" INT NULL REFERENCES food_products(id) ON DELETE SET NULL,
  "entryType" VARCHAR(20) NOT NULL DEFAULT 'catalog',
  "foodName" VARCHAR(200) NOT NULL,
  brand VARCHAR(150) NULL,
  "batchCode" VARCHAR(80) NULL,
  "mealSlot" VARCHAR(20) NOT NULL DEFAULT 'snack',
  "portionGrams" DOUBLE PRECISION NOT NULL,
  "eatenAt" TIMESTAMPTZ NOT NULL,
  "caloriesKcal" DOUBLE PRECISION NULL,
  "sugarsG" DOUBLE PRECISION NULL,
  "sodiumMg" DOUBLE PRECISION NULL,
  "saturatedFatG" DOUBLE PRECISION NULL,
  "proteinG" DOUBLE PRECISION NULL,
  "fiberG" DOUBLE PRECISION NULL,
  notes TEXT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_intake_logs_user_id ON intake_logs ("userId");
CREATE INDEX IF NOT EXISTS idx_intake_logs_product_id ON intake_logs ("productId");
CREATE INDEX IF NOT EXISTS idx_intake_logs_batch_code ON intake_logs ("batchCode");
CREATE INDEX IF NOT EXISTS idx_intake_logs_eaten_at ON intake_logs ("eatenAt");

CREATE TABLE IF NOT EXISTS harmful_intake_alerts (
  id SERIAL PRIMARY KEY,
  "userId" INT NOT NULL,
  "intakeLogId" INT NOT NULL REFERENCES intake_logs(id) ON DELETE CASCADE,
  "productId" INT NULL,
  "batchCode" VARCHAR(80) NULL,
  "foodName" VARCHAR(200) NOT NULL,
  "triggerType" VARCHAR(30) NOT NULL,
  severity VARCHAR(20) NOT NULL DEFAULT 'warning',
  "triggerRule" VARCHAR(200) NOT NULL,
  reason TEXT NOT NULL,
  "sourceRef" VARCHAR(180) NOT NULL,
  "showMedicalHelp" BOOLEAN NOT NULL DEFAULT FALSE,
  "isAcknowledged" BOOLEAN NOT NULL DEFAULT FALSE,
  "acknowledgedAt" TIMESTAMPTZ NULL,
  "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_harmful_alerts_user_id ON harmful_intake_alerts ("userId");
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_intake_log_id ON harmful_intake_alerts ("intakeLogId");
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_product_id ON harmful_intake_alerts ("productId");
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_trigger_type ON harmful_intake_alerts ("triggerType");
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_severity ON harmful_intake_alerts (severity);
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_source_ref ON harmful_intake_alerts ("sourceRef");
CREATE INDEX IF NOT EXISTS idx_harmful_alerts_acknowledged ON harmful_intake_alerts ("isAcknowledged");
