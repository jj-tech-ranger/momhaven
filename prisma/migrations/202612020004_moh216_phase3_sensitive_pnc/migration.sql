-- MomHaven Handbook Phase 3: MOH216 (2025) Serology/HIV, Confidential IPV & Delivery/Postnatal Care

-- 1. Extend PostgreSQL record_type enum
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'SEROLOGY_FOLLOWUP';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'EXPOSED_INFANT_EID';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'CONFIDENTIAL_IPV_ASSESSMENT';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'DELIVERY_RECORD';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'MATERNAL_POSTNATAL_VISIT';
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'CHILD_POSTNATAL_VISIT';

-- 2. serology_followups (MOH216 Pages 8-9)
CREATE TABLE "serology_followups" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "timepoint" TEXT NOT NULL,
    "test_date" DATE NOT NULL,
    "hiv_result" TEXT,
    "syphilis_result" TEXT,
    "hepatitis_b_result" TEXT,
    "prep_eligibility_assessed" BOOLEAN,
    "date_tested_positive" DATE,
    "date_art_initiated" DATE,
    "art_regimen" TEXT,
    "viral_load_stage" TEXT,
    "viral_load_date" DATE,
    "viral_load_result" TEXT,
    "infant_feeding_counselled" BOOLEAN,
    "exclusive_bf_counselled" BOOLEAN,
    "early_initiation_counselled" BOOLEAN,
    "notes" TEXT,

    CONSTRAINT "serology_followups_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "serology_followups_entry_id_key" ON "serology_followups"("entry_id");
CREATE INDEX "serology_followups_pregnancy_id_idx" ON "serology_followups"("pregnancy_id");

ALTER TABLE "serology_followups"
  ADD CONSTRAINT "serology_followups_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "serology_followups"
  ADD CONSTRAINT "serology_followups_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER trg_serology_followups_immutable
  BEFORE UPDATE OR DELETE ON serology_followups
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 3. exposed_infant_eids (MOH216 Pages 8-9, linked to child_profiles)
CREATE TABLE "exposed_infant_eids" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "test_milestone" TEXT NOT NULL,
    "sample_date" DATE NOT NULL,
    "result" TEXT NOT NULL,
    "risk_category" TEXT,
    "arv_prophylaxis_regimen" TEXT,
    "ctx_prophylaxis_started" BOOLEAN,
    "hep_b_birth_dose_given" BOOLEAN,
    "hep_b_immunoglobulin_given" BOOLEAN,
    "notes" TEXT,

    CONSTRAINT "exposed_infant_eids_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "exposed_infant_eids_entry_id_key" ON "exposed_infant_eids"("entry_id");
CREATE INDEX "exposed_infant_eids_child_id_idx" ON "exposed_infant_eids"("child_id");

ALTER TABLE "exposed_infant_eids"
  ADD CONSTRAINT "exposed_infant_eids_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "exposed_infant_eids"
  ADD CONSTRAINT "exposed_infant_eids_child_id_fkey"
  FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TRIGGER trg_exposed_infant_eids_immutable
  BEFORE UPDATE OR DELETE ON exposed_infant_eids
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 4. confidential_ipv_assessments (MOH216 Pages 10 & 24, strictly clinician-only)
CREATE TABLE "confidential_ipv_assessments" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "encounter_context" TEXT NOT NULL,
    "contact_number" INTEGER,
    "assessment_date" DATE NOT NULL,
    "screening_done" BOOLEAN NOT NULL,
    "disclosure_status" TEXT NOT NULL,
    "safety_plan_discussed" BOOLEAN,
    "referral_offered" BOOLEAN,
    "referral_details" TEXT,
    "clinician_notes" TEXT,

    CONSTRAINT "confidential_ipv_assessments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "confidential_ipv_assessments_entry_id_key" ON "confidential_ipv_assessments"("entry_id");
CREATE INDEX "confidential_ipv_assessments_pregnancy_id_idx" ON "confidential_ipv_assessments"("pregnancy_id");

ALTER TABLE "confidential_ipv_assessments"
  ADD CONSTRAINT "confidential_ipv_assessments_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "confidential_ipv_assessments"
  ADD CONSTRAINT "confidential_ipv_assessments_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "confidential_ipv_assessments"
  ADD CONSTRAINT "chk_confidential_ipv_assessments_bounds"
  CHECK (
    contact_number IS NULL OR (contact_number >= 1 AND contact_number <= 20)
  );

CREATE TRIGGER trg_confidential_ipv_assessments_immutable
  BEFORE UPDATE OR DELETE ON confidential_ipv_assessments
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 5. delivery_records (MOH216 Page 15)
CREATE TABLE "delivery_records" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "delivery_date" DATE NOT NULL,
    "delivery_time" TEXT,
    "gestation_weeks" INTEGER,
    "term_status" TEXT,
    "place_of_childbirth" TEXT NOT NULL,
    "mode_of_birth" TEXT NOT NULL,
    "maternal_condition" TEXT,
    "bp_systolic" INTEGER,
    "bp_diastolic" INTEGER,
    "pulse_bpm" INTEGER,
    "temperature_c" DECIMAL(4,1),
    "complications" JSONB,
    "mother_drugs_administered" JSONB,
    "mother_other_drugs" TEXT,
    "postpartum_fp_given" BOOLEAN,
    "conducted_by_cadre" TEXT,
    "skin_to_skin_immediate" BOOLEAN,
    "breastfeeding_within_1hr" BOOLEAN,
    "apgar_1_min" INTEGER,
    "apgar_5_min" INTEGER,
    "apgar_10_min" INTEGER,
    "resuscitation_done" BOOLEAN,
    "baby_drugs_administered" JSONB,
    "birth_length_cm" DECIMAL(4,1),
    "head_circumference_cm" DECIMAL(4,1),
    "delayed_bathing_24hr" BOOLEAN,
    "notes" TEXT,

    CONSTRAINT "delivery_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_records_entry_id_key" ON "delivery_records"("entry_id");
CREATE INDEX "delivery_records_pregnancy_id_idx" ON "delivery_records"("pregnancy_id");

ALTER TABLE "delivery_records"
  ADD CONSTRAINT "delivery_records_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delivery_records"
  ADD CONSTRAINT "delivery_records_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delivery_records"
  ADD CONSTRAINT "chk_delivery_records_bounds"
  CHECK (
    (gestation_weeks IS NULL OR (gestation_weeks >= 20 AND gestation_weeks <= 45))
    AND (apgar_1_min IS NULL OR (apgar_1_min >= 0 AND apgar_1_min <= 10))
    AND (apgar_5_min IS NULL OR (apgar_5_min >= 0 AND apgar_5_min <= 10))
    AND (apgar_10_min IS NULL OR (apgar_10_min >= 0 AND apgar_10_min <= 10))
  );

CREATE TRIGGER trg_delivery_records_immutable
  BEFORE UPDATE OR DELETE ON delivery_records
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 6. maternal_postnatal_visits (MOH216 Pages 24-26)
CREATE TABLE "maternal_postnatal_visits" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "visit_timing" TEXT NOT NULL,
    "visit_date" DATE NOT NULL,
    "bp_systolic" INTEGER,
    "bp_diastolic" INTEGER,
    "temperature_c" DECIMAL(4,1),
    "pulse_bpm" INTEGER,
    "respiratory_rate" INTEGER,
    "general_condition" TEXT,
    "breast_exam" TEXT,
    "cs_wound_status" TEXT,
    "suture_line_status" TEXT,
    "uterine_involution" TEXT,
    "pelvic_exam" TEXT,
    "episiotomy_or_tear" TEXT,
    "fistula_screened" BOOLEAN,
    "fistula_result" TEXT,
    "lochia_notes" TEXT,
    "haemoglobin_gdl" DECIMAL(4,1),
    "fp_counselled" BOOLEAN,
    "fp_method" TEXT,
    "cervical_cancer_screened" BOOLEAN,
    "cervical_screening_method" TEXT,
    "cervical_screening_result" TEXT,
    "breast_cancer_exam_result" TEXT,
    "group_pnc_enrolled" BOOLEAN,
    "phq2_q1" INTEGER,
    "phq2_q2" INTEGER,
    "phq2_score" INTEGER,
    "clinical_notes" TEXT,
    "next_visit_date" DATE,

    CONSTRAINT "maternal_postnatal_visits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "maternal_postnatal_visits_entry_id_key" ON "maternal_postnatal_visits"("entry_id");
CREATE INDEX "maternal_postnatal_visits_pregnancy_id_idx" ON "maternal_postnatal_visits"("pregnancy_id");

ALTER TABLE "maternal_postnatal_visits"
  ADD CONSTRAINT "maternal_postnatal_visits_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maternal_postnatal_visits"
  ADD CONSTRAINT "maternal_postnatal_visits_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maternal_postnatal_visits"
  ADD CONSTRAINT "chk_maternal_postnatal_visits_bounds"
  CHECK (
    (phq2_q1 IS NULL OR (phq2_q1 >= 0 AND phq2_q1 <= 3))
    AND (phq2_q2 IS NULL OR (phq2_q2 >= 0 AND phq2_q2 <= 3))
    AND (phq2_score IS NULL OR (phq2_score >= 0 AND phq2_score <= 6))
  );

CREATE TRIGGER trg_maternal_postnatal_visits_immutable
  BEFORE UPDATE OR DELETE ON maternal_postnatal_visits
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 7. child_postnatal_visits (MOH216 Pages 24-25)
CREATE TABLE "child_postnatal_visits" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "visit_timing" TEXT NOT NULL,
    "visit_date" DATE NOT NULL,
    "general_condition" TEXT,
    "temperature_c" DECIMAL(4,1),
    "respiratory_rate" INTEGER,
    "oxygen_saturation_pct" INTEGER,
    "pallor_present" BOOLEAN,
    "jaundice_present" BOOLEAN,
    "dehydration_present" BOOLEAN,
    "wet_diapers_per_day" INTEGER,
    "exclusive_breastfeeding" BOOLEAN,
    "bf_positioning_correct" BOOLEAN,
    "bf_attachment_good" BOOLEAN,
    "unable_to_breastfeed" BOOLEAN,
    "other_feeds_before_6mo" BOOLEAN,
    "umbilical_cord_status" TEXT,
    "sleep_problems" BOOLEAN,
    "irritable" BOOLEAN,
    "lethargy" BOOLEAN,
    "immunization_started" BOOLEAN,
    "preterm_supplements" JSONB,
    "sickle_cell_screening" TEXT,
    "clinical_notes" TEXT,
    "next_visit_date" DATE,

    CONSTRAINT "child_postnatal_visits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "child_postnatal_visits_entry_id_key" ON "child_postnatal_visits"("entry_id");
CREATE INDEX "child_postnatal_visits_child_id_idx" ON "child_postnatal_visits"("child_id");

ALTER TABLE "child_postnatal_visits"
  ADD CONSTRAINT "child_postnatal_visits_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "child_postnatal_visits"
  ADD CONSTRAINT "child_postnatal_visits_child_id_fkey"
  FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "child_postnatal_visits"
  ADD CONSTRAINT "chk_child_postnatal_visits_bounds"
  CHECK (
    oxygen_saturation_pct IS NULL OR (oxygen_saturation_pct >= 50 AND oxygen_saturation_pct <= 100)
  );

CREATE TRIGGER trg_child_postnatal_visits_immutable
  BEFORE UPDATE OR DELETE ON child_postnatal_visits
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- 8. Lock down PostgREST roles on all 6 new tables if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE serology_followups FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE exposed_infant_eids FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE confidential_ipv_assessments FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE delivery_records FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE maternal_postnatal_visits FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE child_postnatal_visits FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE serology_followups FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE exposed_infant_eids FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE confidential_ipv_assessments FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE delivery_records FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE maternal_postnatal_visits FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE child_postnatal_visits FROM authenticated';
  END IF;
END;
$$;
