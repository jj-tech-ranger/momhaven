-- MomHaven Handbook Phase 2: MOH216 (2025) Investigations, O-POCUS & Preventive Services / IFAS

-- 1. Extend PostgreSQL record_type enum
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'ANTENATAL_INVESTIGATION';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'OPOCUS_FINDING';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'PREVENTIVE_INTERVENTION';

-- 2. Create antenatal_investigations table (MOH216 Page 7)
CREATE TABLE "antenatal_investigations" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "investigation_type" TEXT NOT NULL,
    "date_performed" DATE NOT NULL,
    "result_value" TEXT,
    "result_unit" TEXT,
    "result_status" TEXT NOT NULL,
    "facility_or_lab" TEXT,
    "contact_number" INTEGER,
    "follow_up_action" TEXT,
    "notes" TEXT,

    CONSTRAINT "antenatal_investigations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "antenatal_investigations_entry_id_key"
  ON "antenatal_investigations"("entry_id");

CREATE INDEX "antenatal_investigations_pregnancy_id_idx"
  ON "antenatal_investigations"("pregnancy_id");

ALTER TABLE "antenatal_investigations"
  ADD CONSTRAINT "antenatal_investigations_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "antenatal_investigations"
  ADD CONSTRAINT "antenatal_investigations_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "antenatal_investigations"
  ADD CONSTRAINT "chk_antenatal_investigations_bounds"
  CHECK (
    contact_number IS NULL OR (contact_number >= 1 AND contact_number <= 20)
  );

CREATE TRIGGER trg_antenatal_investigations_immutable
  BEFORE UPDATE OR DELETE ON antenatal_investigations
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 3. Create opocus_findings table (MOH216 Page 11)
CREATE TABLE "opocus_findings" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "trimester" INTEGER NOT NULL,
    "exam_date" DATE NOT NULL,
    "contact_number" INTEGER,
    "single_fetus_normal" BOOLEAN,
    "fetus_count" INTEGER,
    "placenta_fundal_normal" BOOLEAN,
    "placenta_location" TEXT,
    "presentation_cephalic_normal" BOOLEAN,
    "fetal_presentation" TEXT,
    "lie_longitudinal_normal" BOOLEAN,
    "fetal_lie" TEXT,
    "sdvp_normal" BOOLEAN,
    "sdvp_cm" DECIMAL(4,1),
    "fhr_normal" BOOLEAN,
    "fhr_bpm" INTEGER,
    "biometrics_correlate_normal" BOOLEAN,
    "follow_up_care" TEXT NOT NULL,
    "notes" TEXT,

    CONSTRAINT "opocus_findings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "opocus_findings_entry_id_key"
  ON "opocus_findings"("entry_id");

CREATE INDEX "opocus_findings_pregnancy_id_idx"
  ON "opocus_findings"("pregnancy_id");

ALTER TABLE "opocus_findings"
  ADD CONSTRAINT "opocus_findings_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "opocus_findings"
  ADD CONSTRAINT "opocus_findings_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "opocus_findings"
  ADD CONSTRAINT "chk_opocus_findings_bounds"
  CHECK (
    trimester >= 1 AND trimester <= 3
    AND (contact_number IS NULL OR (contact_number >= 1 AND contact_number <= 20))
    AND (fetus_count IS NULL OR (fetus_count >= 1 AND fetus_count <= 6))
  );

CREATE TRIGGER trg_opocus_findings_immutable
  BEFORE UPDATE OR DELETE ON opocus_findings
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 4. Create preventive_interventions table (MOH216 Page 13)
CREATE TABLE "preventive_interventions" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "category" TEXT NOT NULL,
    "item_name" TEXT NOT NULL,
    "dose_number" INTEGER,
    "contact_number" INTEGER,
    "gestation_weeks" INTEGER,
    "quantity_dispensed" INTEGER,
    "dosage_instructions" TEXT,
    "date_given" DATE NOT NULL,
    "next_due_date" DATE,
    "continued" BOOLEAN,
    "adherence_notes" TEXT,

    CONSTRAINT "preventive_interventions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "preventive_interventions_entry_id_key"
  ON "preventive_interventions"("entry_id");

CREATE INDEX "preventive_interventions_pregnancy_id_idx"
  ON "preventive_interventions"("pregnancy_id");

ALTER TABLE "preventive_interventions"
  ADD CONSTRAINT "preventive_interventions_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "preventive_interventions"
  ADD CONSTRAINT "preventive_interventions_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "preventive_interventions"
  ADD CONSTRAINT "chk_preventive_interventions_bounds"
  CHECK (
    (dose_number IS NULL OR (dose_number >= 1 AND dose_number <= 12))
    AND (contact_number IS NULL OR (contact_number >= 1 AND contact_number <= 20))
    AND (gestation_weeks IS NULL OR (gestation_weeks >= 0 AND gestation_weeks <= 45))
    AND (quantity_dispensed IS NULL OR (quantity_dispensed >= 0 AND quantity_dispensed <= 500))
  );

CREATE TRIGGER trg_preventive_interventions_immutable
  BEFORE UPDATE OR DELETE ON preventive_interventions
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 5. Lock down PostgREST roles on all 3 new tables if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE antenatal_investigations FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE opocus_findings FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE preventive_interventions FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE antenatal_investigations FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE opocus_findings FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE preventive_interventions FROM authenticated';
  END IF;
END;
$$;
