-- MomHaven Handbook Phase 1: MOH216 (2025) Essential ANC Foundation
-- 1. Add MATERNAL_BOOKING_PROFILE to record_type enum
ALTER TYPE "record_type" ADD VALUE IF NOT EXISTS 'MATERNAL_BOOKING_PROFILE';

-- 2. Expand anc_contacts with nullable MOH216 Page 10/12/14 clinical columns
ALTER TABLE "anc_contacts"
  ADD COLUMN IF NOT EXISTS "urinalysis_done" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "urinalysis_findings" JSONB,
  ADD COLUMN IF NOT EXISTS "pallor_present" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "opocus_done" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "phq2_q1" INTEGER,
  ADD COLUMN IF NOT EXISTS "phq2_q2" INTEGER,
  ADD COLUMN IF NOT EXISTS "phq2_score" INTEGER,
  ADD COLUMN IF NOT EXISTS "danger_signs" JSONB,
  ADD COLUMN IF NOT EXISTS "danger_signs_action" TEXT,
  ADD COLUMN IF NOT EXISTS "clinical_notes" TEXT,
  ADD COLUMN IF NOT EXISTS "referral_notes" TEXT;

-- Replace the legacy contact_number <= 8 constraint with 1..20, PHQ-2 bounds,
-- and preserve strict null clinical-field enforcement on MOTHER_REPORTED rows
ALTER TABLE "anc_contacts"
  DROP CONSTRAINT IF EXISTS "chk_anc_contacts_bounds_and_origin";

ALTER TABLE "anc_contacts"
  ADD CONSTRAINT "chk_anc_contacts_bounds_and_origin"
  CHECK (
    contact_number >= 1
    AND contact_number <= 20
    AND (phq2_q1 IS NULL OR (phq2_q1 >= 0 AND phq2_q1 <= 3))
    AND (phq2_q2 IS NULL OR (phq2_q2 >= 0 AND phq2_q2 <= 3))
    AND (phq2_score IS NULL OR (phq2_score >= 0 AND phq2_score <= 6))
    AND (
      origin <> 'MOTHER_REPORTED'
      OR (
        recorded_gestation IS NULL
        AND weight_kg IS NULL
        AND bp_systolic IS NULL
        AND bp_diastolic IS NULL
        AND hb_g_dl IS NULL
        AND muac_cm IS NULL
        AND fundal_height_cm IS NULL
        AND presentation IS NULL
        AND lie IS NULL
        AND fetal_heart_rate IS NULL
        AND fetal_movement IS NULL
        AND urinalysis_done IS NULL
        AND urinalysis_findings IS NULL
        AND pallor_present IS NULL
        AND opocus_done IS NULL
        AND phq2_q1 IS NULL
        AND phq2_q2 IS NULL
        AND phq2_score IS NULL
        AND danger_signs IS NULL
        AND danger_signs_action IS NULL
        AND clinical_notes IS NULL
        AND referral_notes IS NULL
      )
    )
  );

-- 3. Create maternal_booking_profiles table (MOH216 Pages 3, 5, 6, 7)
CREATE TABLE "maternal_booking_profiles" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "anc_number" TEXT,
    "pnc_number" TEXT,
    "group_anc" BOOLEAN,
    "booking_height_cm" DECIMAL(5,1),
    "booking_weight_kg" DECIMAL(5,2),
    "booking_bmi" DECIMAL(4,1),
    "marital_status" TEXT,
    "county" TEXT,
    "sub_county" TEXT,
    "ward" TEXT,
    "chu_name" TEXT,
    "education_level" TEXT,
    "next_of_kin_name" TEXT,
    "next_of_kin_relationship" TEXT,
    "next_of_kin_phone" TEXT,
    "surgical_history" TEXT,
    "has_diabetes" BOOLEAN,
    "has_hypertension" BOOLEAN,
    "has_blood_transfusion" BOOLEAN,
    "has_tb_history" BOOLEAN,
    "has_mental_illness_history" BOOLEAN,
    "drug_allergies" TEXT,
    "other_allergies" TEXT,
    "family_multiple_pregnancy" BOOLEAN,
    "family_history_other" TEXT,
    "preconception_care" BOOLEAN,
    "preconception_notes" TEXT,
    "previous_pregnancies" JSONB,
    "general_exam" TEXT,
    "booking_bp_systolic" INTEGER,
    "booking_bp_diastolic" INTEGER,
    "booking_pulse_bpm" INTEGER,
    "cvs_exam" TEXT,
    "respiratory_exam" TEXT,
    "breast_exam" TEXT,
    "abdominal_exam" TEXT,
    "genital_exam" TEXT,
    "phq2_q1" INTEGER,
    "phq2_q2" INTEGER,
    "phq2_score" INTEGER,
    "phq2_action" TEXT,

    CONSTRAINT "maternal_booking_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "maternal_booking_profiles_entry_id_key"
  ON "maternal_booking_profiles"("entry_id");

CREATE INDEX "maternal_booking_profiles_pregnancy_id_idx"
  ON "maternal_booking_profiles"("pregnancy_id");

ALTER TABLE "maternal_booking_profiles"
  ADD CONSTRAINT "maternal_booking_profiles_entry_id_fkey"
  FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maternal_booking_profiles"
  ADD CONSTRAINT "maternal_booking_profiles_pregnancy_id_fkey"
  FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "maternal_booking_profiles"
  ADD CONSTRAINT "chk_maternal_booking_profiles_bounds"
  CHECK (
    (booking_height_cm IS NULL OR booking_height_cm > 0)
    AND (booking_weight_kg IS NULL OR booking_weight_kg > 0)
    AND (booking_bmi IS NULL OR booking_bmi > 0)
    AND (phq2_q1 IS NULL OR (phq2_q1 >= 0 AND phq2_q1 <= 3))
    AND (phq2_q2 IS NULL OR (phq2_q2 >= 0 AND phq2_q2 <= 3))
    AND (phq2_score IS NULL OR (phq2_score >= 0 AND phq2_score <= 6))
  );

-- Enforce single current booking profile per pregnancy episode
CREATE UNIQUE INDEX IF NOT EXISTS uniq_current_maternal_booking_profile
  ON maternal_booking_profiles (pregnancy_id)
  WHERE is_current = true;

-- Immutability trigger matching maternal_obstetric_entries:
-- allows only is_current flip from true -> false on supersession; blocks DELETE & clinical edits
CREATE TRIGGER trg_maternal_booking_profiles_immutable
  BEFORE UPDATE OR DELETE ON maternal_booking_profiles
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

-- Lock down PostgREST roles on the new table if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE maternal_booking_profiles FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE maternal_booking_profiles FROM authenticated';
  END IF;
END;
$$;
