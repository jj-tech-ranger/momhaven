-- ============================================================================
-- 1. Partial unique indexes
-- ============================================================================

CREATE UNIQUE INDEX uq_one_verifier_per_clinic
  ON clinic_staff_identities (clinic_id)
  WHERE is_designated_verifier = true AND is_active = true;

CREATE UNIQUE INDEX uq_active_relationship
  ON clinic_relationships (mother_id, clinic_id)
  WHERE current_state IN ('PENDING', 'APPROVED');

CREATE UNIQUE INDEX uq_active_pregnancy_grant
  ON record_access_grants (clinic_id, pregnancy_id)
  WHERE current_state = 'ACTIVE' AND pregnancy_id IS NOT NULL;

CREATE UNIQUE INDEX uq_active_child_grant
  ON record_access_grants (clinic_id, child_id)
  WHERE current_state = 'ACTIVE' AND child_id IS NOT NULL;

CREATE UNIQUE INDEX uq_one_active_pregnancy
  ON pregnancy_episodes (mother_id)
  WHERE current_state = 'ACTIVE';

CREATE UNIQUE INDEX uq_anc_contact_per_origin
  ON anc_contacts (pregnancy_id, origin, contact_number)
  WHERE is_current = true;

CREATE UNIQUE INDEX uq_reminder_sent_once_per_channel
  ON reminder_delivery_attempts (plan_id, channel)
  WHERE delivery_state = 'SENT';

-- ============================================================================
-- 2. CHECK constraints
-- ============================================================================

ALTER TABLE record_access_grants
  ADD CONSTRAINT chk_record_access_grants_target
  CHECK (
    (target_type = 'PREGNANCY' AND pregnancy_id IS NOT NULL AND child_id IS NULL)
    OR (target_type = 'CHILD' AND child_id IS NOT NULL AND pregnancy_id IS NULL)
  );

ALTER TABLE record_entries
  ADD CONSTRAINT chk_record_entries_provenance_and_correction
  CHECK (
    (predecessor_entry_id IS NULL OR length(trim(COALESCE(correction_reason, ''))) > 0)
    AND (
      (origin = 'CLINIC_RECORDED' AND creating_clinic_id IS NOT NULL)
      OR (origin <> 'CLINIC_RECORDED' AND creating_clinic_id IS NULL)
    )
  );

ALTER TABLE maternal_obstetric_entries
  ADD CONSTRAINT chk_maternal_obstetric_non_negative
  CHECK (
    (gravida IS NULL OR gravida >= 0)
    AND (parity IS NULL OR parity >= 0)
  );

ALTER TABLE pregnancy_dating_entries
  ADD CONSTRAINT chk_pregnancy_dating_not_empty
  CHECK (lmp_date IS NOT NULL OR edd_date IS NOT NULL);

ALTER TABLE anc_contacts
  ADD CONSTRAINT chk_anc_contacts_bounds_and_origin
  CHECK (
    contact_number BETWEEN 1 AND 8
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
      )
    )
  );

ALTER TABLE growth_measurements
  ADD CONSTRAINT chk_growth_measurements_not_empty
  CHECK (weight_kg IS NOT NULL OR length_height_cm IS NOT NULL);

ALTER TABLE reminder_delivery_attempts
  ADD CONSTRAINT chk_reminder_delivery_attempt_number
  CHECK (attempt_number BETWEEN 1 AND 3);

ALTER TABLE duplicate_child_resolutions
  ADD CONSTRAINT chk_duplicate_child_resolutions_reason
  CHECK (length(trim(reason)) > 0);

ALTER TABLE correction_requests
  ADD CONSTRAINT chk_correction_requests_note
  CHECK (length(trim(note)) > 0);

-- ============================================================================
-- 3. Immutability triggers
-- ============================================================================

CREATE OR REPLACE FUNCTION prevent_append_only_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % is not permitted', TG_TABLE_NAME, TG_OP;
END;
$$;

CREATE TRIGGER trg_record_entries_append_only
  BEFORE UPDATE OR DELETE ON record_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_verification_events_append_only
  BEFORE UPDATE OR DELETE ON verification_events
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_audit_events_append_only
  BEFORE UPDATE OR DELETE ON audit_events
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_staff_login_status_history_append_only
  BEFORE UPDATE OR DELETE ON staff_login_status_history
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_clinic_relationship_state_history_append_only
  BEFORE UPDATE OR DELETE ON clinic_relationship_state_history
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_record_access_grant_state_history_append_only
  BEFORE UPDATE OR DELETE ON record_access_grant_state_history
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_pregnancy_state_history_append_only
  BEFORE UPDATE OR DELETE ON pregnancy_state_history
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_duplicate_child_resolutions_append_only
  BEFORE UPDATE OR DELETE ON duplicate_child_resolutions
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_mother_completions_append_only
  BEFORE UPDATE OR DELETE ON mother_completions
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE TRIGGER trg_clinic_attendances_append_only
  BEFORE UPDATE OR DELETE ON clinic_attendances
  FOR EACH ROW EXECUTE FUNCTION prevent_append_only_mutation();

CREATE OR REPLACE FUNCTION prevent_clinical_subtable_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Table % is append-only; DELETE is not permitted', TG_TABLE_NAME;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.is_current IS TRUE
       AND NEW.is_current IS FALSE
       AND (to_jsonb(OLD) - 'is_current') IS NOT DISTINCT FROM (to_jsonb(NEW) - 'is_current') THEN
      RETURN NEW;
    END IF;
    RAISE EXCEPTION 'Table % only permits transitioning is_current from true to false without modifying other columns', TG_TABLE_NAME;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_maternal_obstetric_entries_immutable
  BEFORE UPDATE OR DELETE ON maternal_obstetric_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_pregnancy_dating_entries_immutable
  BEFORE UPDATE OR DELETE ON pregnancy_dating_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_anc_contacts_immutable
  BEFORE UPDATE OR DELETE ON anc_contacts
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_birth_reports_immutable
  BEFORE UPDATE OR DELETE ON birth_reports
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_child_profile_entries_immutable
  BEFORE UPDATE OR DELETE ON child_profile_entries
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_child_lifecycle_history_immutable
  BEFORE UPDATE OR DELETE ON child_lifecycle_history
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_immunization_administrations_immutable
  BEFORE UPDATE OR DELETE ON immunization_administrations
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE TRIGGER trg_growth_measurements_immutable
  BEFORE UPDATE OR DELETE ON growth_measurements
  FOR EACH ROW EXECUTE FUNCTION prevent_clinical_subtable_mutation();

CREATE OR REPLACE FUNCTION prevent_reminder_attempt_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Table % does not permit DELETE', TG_TABLE_NAME;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.delivery_state = 'SENT' THEN
      RAISE EXCEPTION 'Table % does not permit UPDATE once delivery_state is SENT', TG_TABLE_NAME;
    END IF;

    IF NEW.plan_id IS DISTINCT FROM OLD.plan_id
       OR NEW.channel IS DISTINCT FROM OLD.channel
       OR NEW.idempotency_key IS DISTINCT FROM OLD.idempotency_key
       OR NEW.attempt_number IS DISTINCT FROM OLD.attempt_number THEN
      RAISE EXCEPTION 'Table % does not permit changing plan_id, channel, idempotency_key, or attempt_number', TG_TABLE_NAME;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_reminder_delivery_attempts_immutable
  BEFORE UPDATE OR DELETE ON reminder_delivery_attempts
  FOR EACH ROW EXECUTE FUNCTION prevent_reminder_attempt_mutation();

-- ============================================================================
-- 4. PostgREST role lockdown
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon';
  END IF;

  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON ALL TABLES IN SCHEMA public FROM authenticated';
    EXECUTE 'REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM authenticated';
    EXECUTE 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM authenticated';
  END IF;
END;
$$;
