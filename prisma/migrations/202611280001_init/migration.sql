-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('MOTHER', 'CLINIC_ACCOUNT_HOLDER', 'HEALTHCARE_WORKER');

-- CreateEnum
CREATE TYPE "auth_token_purpose" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "staff_login_status" AS ENUM ('ACTIVE', 'REMOVED');

-- CreateEnum
CREATE TYPE "relationship_state" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'ENDED');

-- CreateEnum
CREATE TYPE "grant_state" AS ENUM ('ACTIVE', 'REVOKED', 'RELATIONSHIP_ENDED');

-- CreateEnum
CREATE TYPE "grant_target_type" AS ENUM ('PREGNANCY', 'CHILD');

-- CreateEnum
CREATE TYPE "notification_template_code" AS ENUM ('N_1', 'N_2', 'N_3');

-- CreateEnum
CREATE TYPE "record_origin" AS ENUM ('MOTHER_REPORTED', 'CLINIC_RECORDED', 'SYSTEM_GENERATED');

-- CreateEnum
CREATE TYPE "record_type" AS ENUM ('MATERNAL_OBSTETRIC', 'PREGNANCY_DATING', 'ANC_CONTACT', 'BIRTH_REPORT', 'CHILD_PROFILE', 'CHILD_LIFECYCLE', 'IMMUNIZATION', 'GROWTH_MEASUREMENT');

-- CreateEnum
CREATE TYPE "correction_request_state" AS ENUM ('OPEN', 'CORRECTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "pregnancy_state" AS ENUM ('ACTIVE', 'CLOSED_WITH_BIRTH', 'ENDED_WITHOUT_LIVE_BIRTH');

-- CreateEnum
CREATE TYPE "birth_outcome" AS ENUM ('LIVE_BIRTH', 'STILLBIRTH');

-- CreateEnum
CREATE TYPE "proposal_state" AS ENUM ('PENDING', 'ON_HOLD', 'CONFIRMED', 'REJECTED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "child_state" AS ENUM ('ACTIVE', 'TRACKING_ENDED', 'DECEASED');

-- CreateEnum
CREATE TYPE "child_sex" AS ENUM ('FEMALE', 'MALE', 'UNSPECIFIED');

-- CreateEnum
CREATE TYPE "duplicate_choice" AS ENUM ('SAME_CHILD', 'DIFFERENT_CHILD');

-- CreateEnum
CREATE TYPE "immunization_antigen" AS ENUM ('BCG', 'ORAL_POLIO', 'IPV', 'PENTAVALENT', 'PCV', 'ROTAVIRUS', 'MEASLES_RUBELLA', 'TYPHOID_CONJUGATE');

-- CreateEnum
CREATE TYPE "reminder_plan_state" AS ENUM ('PLANNED', 'CANCELLED', 'SUPERSEDED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "reminder_channel" AS ENUM ('IN_APP', 'EMAIL');

-- CreateEnum
CREATE TYPE "delivery_state" AS ENUM ('QUEUED', 'DEFERRED', 'SENT', 'FAILED', 'NOT_SENT_OPT_OUT', 'NOT_SENT_PAST_DATE');

-- CreateEnum
CREATE TYPE "audit_outcome" AS ENUM ('SUCCESS', 'DENIED', 'FAILED');

-- CreateTable
CREATE TABLE "user_accounts" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "user_role" NOT NULL,
    "email_verified_at" TIMESTAMPTZ(6),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "purpose" "auth_token_purpose" NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_active_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mothers" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "phone" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mothers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_facilities" (
    "id" UUID NOT NULL,
    "account_holder_user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "kmhfr_code" TEXT,
    "location_summary" TEXT NOT NULL,
    "is_seeded" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_facilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_staff_identities" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "is_designated_verifier" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "removed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_staff_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_login_status_history" (
    "id" UUID NOT NULL,
    "staff_id" UUID NOT NULL,
    "changed_by_user_id" UUID NOT NULL,
    "status" "staff_login_status" NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_login_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_relationships" (
    "id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "current_state" "relationship_state" NOT NULL DEFAULT 'PENDING',
    "requested_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMPTZ(6),
    "ended_at" TIMESTAMPTZ(6),
    "ended_by_user_id" UUID,

    CONSTRAINT "clinic_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_relationship_state_history" (
    "id" UUID NOT NULL,
    "relationship_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "state" "relationship_state" NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_relationship_state_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_access_grants" (
    "id" UUID NOT NULL,
    "relationship_id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "target_type" "grant_target_type" NOT NULL,
    "pregnancy_id" UUID,
    "child_id" UUID,
    "current_state" "grant_state" NOT NULL DEFAULT 'ACTIVE',
    "sharing_notice_version" TEXT NOT NULL,
    "sharing_notice_acknowledged_at" TIMESTAMPTZ(6) NOT NULL,
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "record_access_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_access_grant_state_history" (
    "id" UUID NOT NULL,
    "grant_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "state" "grant_state" NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "record_access_grant_state_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "in_app_notifications" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "template_code" "notification_template_code" NOT NULL,
    "clinic_name" TEXT,
    "message_text" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "in_app_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "record_entries" (
    "id" UUID NOT NULL,
    "record_type" "record_type" NOT NULL,
    "target_type" "grant_target_type" NOT NULL,
    "target_id" UUID NOT NULL,
    "origin" "record_origin" NOT NULL,
    "author_user_id" UUID NOT NULL,
    "creating_clinic_id" UUID,
    "predecessor_entry_id" UUID,
    "event_date" DATE NOT NULL,
    "entry_timestamp" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "correction_reason" TEXT,

    CONSTRAINT "record_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "correction_requests" (
    "id" UUID NOT NULL,
    "target_entry_id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "responsible_clinic_id" UUID NOT NULL,
    "resolved_by_staff_id" UUID,
    "linked_correction_entry_id" UUID,
    "note" TEXT NOT NULL,
    "status" "correction_request_state" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMPTZ(6),

    CONSTRAINT "correction_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_events" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "verifier_staff_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "verified_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "maternal_obstetric_entries" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "gravida" INTEGER,
    "parity" INTEGER,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "maternal_obstetric_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pregnancy_episodes" (
    "id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "current_state" "pregnancy_state" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMPTZ(6),

    CONSTRAINT "pregnancy_episodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pregnancy_dating_entries" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "lmp_date" DATE,
    "edd_date" DATE,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "pregnancy_dating_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pregnancy_state_history" (
    "id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "actor_user_id" UUID NOT NULL,
    "entry_id" UUID,
    "state" "pregnancy_state" NOT NULL,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pregnancy_state_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anc_contacts" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "origin" "record_origin" NOT NULL,
    "contact_number" INTEGER NOT NULL,
    "contact_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "recorded_gestation" TEXT,
    "weight_kg" DECIMAL(5,2),
    "bp_systolic" INTEGER,
    "bp_diastolic" INTEGER,
    "hb_g_dl" DECIMAL(4,1),
    "muac_cm" DECIMAL(4,1),
    "fundal_height_cm" DECIMAL(4,1),
    "presentation" TEXT,
    "lie" TEXT,
    "fetal_heart_rate" INTEGER,
    "fetal_movement" BOOLEAN,
    "next_visit_date" DATE,

    CONSTRAINT "anc_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "birth_events" (
    "id" UUID NOT NULL,
    "pregnancy_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "birth_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "newborn_outcomes" (
    "id" UUID NOT NULL,
    "birth_event_id" UUID NOT NULL,
    "created_by_user_id" UUID NOT NULL,
    "outcome_index" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "newborn_outcomes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "birth_reports" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "birth_event_id" UUID NOT NULL,
    "newborn_outcome_id" UUID NOT NULL,
    "birth_date" DATE NOT NULL,
    "birth_time" TEXT,
    "mode_of_birth" TEXT NOT NULL,
    "outcome" "birth_outcome" NOT NULL,
    "place_of_birth" TEXT NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "birth_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child_profile_proposals" (
    "id" UUID NOT NULL,
    "newborn_outcome_id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "state" "proposal_state" NOT NULL DEFAULT 'PENDING',
    "provisional_name" TEXT,
    "sex" "child_sex" NOT NULL DEFAULT 'UNSPECIFIED',
    "birth_date" DATE NOT NULL,
    "decided_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_profile_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child_profiles" (
    "id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "newborn_outcome_id" UUID,
    "current_state" "child_state" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child_profile_entries" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "full_name" TEXT,
    "sex" "child_sex" NOT NULL,
    "date_of_birth" DATE NOT NULL,
    "gestation_at_birth" INTEGER,
    "birth_weight_g" INTEGER,
    "birth_length_cm" DECIMAL(4,1),
    "birth_order" INTEGER,
    "date_first_seen" DATE,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "child_profile_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "duplicate_child_resolutions" (
    "id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "matched_child_id" UUID,
    "matched_proposal_id" UUID,
    "created_child_id" UUID,
    "choice" "duplicate_choice" NOT NULL,
    "reason" TEXT NOT NULL,
    "decided_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "duplicate_child_resolutions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "child_lifecycle_history" (
    "id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "entry_id" UUID,
    "state" "child_state" NOT NULL,
    "effective_date" DATE NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT true,
    "changed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "child_lifecycle_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "immunization_administrations" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "antigen" "immunization_antigen" NOT NULL,
    "dose_label" TEXT NOT NULL,
    "date_given" DATE NOT NULL,
    "next_visit_date" DATE,
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "immunization_administrations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "growth_measurements" (
    "id" UUID NOT NULL,
    "entry_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "measured_date" DATE NOT NULL,
    "weight_kg" DECIMAL(5,2),
    "length_height_cm" DECIMAL(5,1),
    "is_current" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "growth_measurements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminder_plans" (
    "id" UUID NOT NULL,
    "mother_id" UUID NOT NULL,
    "creator_user_id" UUID NOT NULL,
    "creating_clinic_id" UUID,
    "source_entry_id" UUID,
    "superseded_by_plan_id" UUID,
    "target_type" "grant_target_type" NOT NULL,
    "target_id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "visit_scheduled_for" TIMESTAMPTZ(6) NOT NULL,
    "notify_at" TIMESTAMPTZ(6) NOT NULL,
    "state" "reminder_plan_state" NOT NULL DEFAULT 'PLANNED',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reminder_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reminder_preferences" (
    "mother_id" UUID NOT NULL,
    "in_app_enabled" BOOLEAN NOT NULL DEFAULT true,
    "email_enabled" BOOLEAN NOT NULL DEFAULT true,
    "opted_out" BOOLEAN NOT NULL DEFAULT false,
    "quiet_start_time" TEXT NOT NULL DEFAULT '21:00',
    "quiet_end_time" TEXT NOT NULL DEFAULT '07:00',
    "timezone" TEXT NOT NULL DEFAULT 'Africa/Nairobi',
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "reminder_preferences_pkey" PRIMARY KEY ("mother_id")
);

-- CreateTable
CREATE TABLE "reminder_delivery_attempts" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "channel" "reminder_channel" NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "delivery_state" "delivery_state" NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "error_code" TEXT,

    CONSTRAINT "reminder_delivery_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mother_completions" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "completed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mother_completions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinic_attendances" (
    "id" UUID NOT NULL,
    "plan_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "recorded_by_staff_id" UUID NOT NULL,
    "attended_at" TIMESTAMPTZ(6) NOT NULL,
    "recorded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinic_attendances_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" UUID NOT NULL,
    "actor_user_id" UUID,
    "clinic_id" UUID,
    "actor_role" "user_role",
    "action_type" TEXT NOT NULL,
    "target_type" TEXT NOT NULL,
    "target_id" UUID,
    "outcome" "audit_outcome" NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_email_key" ON "user_accounts"("email");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_token_hash_key" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_token_hash_key" ON "user_sessions"("token_hash");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mothers_user_id_key" ON "mothers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_facilities_account_holder_user_id_key" ON "clinic_facilities"("account_holder_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_staff_identities_user_id_key" ON "clinic_staff_identities"("user_id");

-- CreateIndex
CREATE INDEX "clinic_relationships_mother_id_clinic_id_idx" ON "clinic_relationships"("mother_id", "clinic_id");

-- CreateIndex
CREATE INDEX "record_access_grants_clinic_id_current_state_idx" ON "record_access_grants"("clinic_id", "current_state");

-- CreateIndex
CREATE UNIQUE INDEX "record_entries_predecessor_entry_id_key" ON "record_entries"("predecessor_entry_id");

-- CreateIndex
CREATE INDEX "record_entries_target_type_target_id_idx" ON "record_entries"("target_type", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_events_entry_id_key" ON "verification_events"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "maternal_obstetric_entries_entry_id_key" ON "maternal_obstetric_entries"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "pregnancy_dating_entries_entry_id_key" ON "pregnancy_dating_entries"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "anc_contacts_entry_id_key" ON "anc_contacts"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "birth_events_pregnancy_id_key" ON "birth_events"("pregnancy_id");

-- CreateIndex
CREATE UNIQUE INDEX "newborn_outcomes_birth_event_id_outcome_index_key" ON "newborn_outcomes"("birth_event_id", "outcome_index");

-- CreateIndex
CREATE UNIQUE INDEX "birth_reports_entry_id_key" ON "birth_reports"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "child_profile_proposals_newborn_outcome_id_key" ON "child_profile_proposals"("newborn_outcome_id");

-- CreateIndex
CREATE UNIQUE INDEX "child_profiles_newborn_outcome_id_key" ON "child_profiles"("newborn_outcome_id");

-- CreateIndex
CREATE UNIQUE INDEX "child_profile_entries_entry_id_key" ON "child_profile_entries"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "child_lifecycle_history_entry_id_key" ON "child_lifecycle_history"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "immunization_administrations_entry_id_key" ON "immunization_administrations"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "growth_measurements_entry_id_key" ON "growth_measurements"("entry_id");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_plans_superseded_by_plan_id_key" ON "reminder_plans"("superseded_by_plan_id");

-- CreateIndex
CREATE INDEX "reminder_plans_mother_id_state_notify_at_idx" ON "reminder_plans"("mother_id", "state", "notify_at");

-- CreateIndex
CREATE UNIQUE INDEX "reminder_delivery_attempts_idempotency_key_key" ON "reminder_delivery_attempts"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "mother_completions_plan_id_key" ON "mother_completions"("plan_id");

-- CreateIndex
CREATE UNIQUE INDEX "clinic_attendances_plan_id_key" ON "clinic_attendances"("plan_id");

-- CreateIndex
CREATE INDEX "audit_events_occurred_at_idx" ON "audit_events"("occurred_at");

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mothers" ADD CONSTRAINT "mothers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_facilities" ADD CONSTRAINT "clinic_facilities_account_holder_user_id_fkey" FOREIGN KEY ("account_holder_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_staff_identities" ADD CONSTRAINT "clinic_staff_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_staff_identities" ADD CONSTRAINT "clinic_staff_identities_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_login_status_history" ADD CONSTRAINT "staff_login_status_history_staff_id_fkey" FOREIGN KEY ("staff_id") REFERENCES "clinic_staff_identities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_login_status_history" ADD CONSTRAINT "staff_login_status_history_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_relationships" ADD CONSTRAINT "clinic_relationships_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_relationships" ADD CONSTRAINT "clinic_relationships_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_relationships" ADD CONSTRAINT "clinic_relationships_ended_by_user_id_fkey" FOREIGN KEY ("ended_by_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_relationship_state_history" ADD CONSTRAINT "clinic_relationship_state_history_relationship_id_fkey" FOREIGN KEY ("relationship_id") REFERENCES "clinic_relationships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_relationship_state_history" ADD CONSTRAINT "clinic_relationship_state_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grants" ADD CONSTRAINT "record_access_grants_relationship_id_fkey" FOREIGN KEY ("relationship_id") REFERENCES "clinic_relationships"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grants" ADD CONSTRAINT "record_access_grants_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grants" ADD CONSTRAINT "record_access_grants_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grants" ADD CONSTRAINT "record_access_grants_pregnancy_id_fkey" FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grants" ADD CONSTRAINT "record_access_grants_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grant_state_history" ADD CONSTRAINT "record_access_grant_state_history_grant_id_fkey" FOREIGN KEY ("grant_id") REFERENCES "record_access_grants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_access_grant_state_history" ADD CONSTRAINT "record_access_grant_state_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "in_app_notifications" ADD CONSTRAINT "in_app_notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_entries" ADD CONSTRAINT "record_entries_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_entries" ADD CONSTRAINT "record_entries_creating_clinic_id_fkey" FOREIGN KEY ("creating_clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "record_entries" ADD CONSTRAINT "record_entries_predecessor_entry_id_fkey" FOREIGN KEY ("predecessor_entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_target_entry_id_fkey" FOREIGN KEY ("target_entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_responsible_clinic_id_fkey" FOREIGN KEY ("responsible_clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_resolved_by_staff_id_fkey" FOREIGN KEY ("resolved_by_staff_id") REFERENCES "clinic_staff_identities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "correction_requests" ADD CONSTRAINT "correction_requests_linked_correction_entry_id_fkey" FOREIGN KEY ("linked_correction_entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_verifier_staff_id_fkey" FOREIGN KEY ("verifier_staff_id") REFERENCES "clinic_staff_identities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maternal_obstetric_entries" ADD CONSTRAINT "maternal_obstetric_entries_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maternal_obstetric_entries" ADD CONSTRAINT "maternal_obstetric_entries_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_episodes" ADD CONSTRAINT "pregnancy_episodes_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_dating_entries" ADD CONSTRAINT "pregnancy_dating_entries_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_dating_entries" ADD CONSTRAINT "pregnancy_dating_entries_pregnancy_id_fkey" FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_state_history" ADD CONSTRAINT "pregnancy_state_history_pregnancy_id_fkey" FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_state_history" ADD CONSTRAINT "pregnancy_state_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pregnancy_state_history" ADD CONSTRAINT "pregnancy_state_history_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anc_contacts" ADD CONSTRAINT "anc_contacts_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "anc_contacts" ADD CONSTRAINT "anc_contacts_pregnancy_id_fkey" FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_events" ADD CONSTRAINT "birth_events_pregnancy_id_fkey" FOREIGN KEY ("pregnancy_id") REFERENCES "pregnancy_episodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newborn_outcomes" ADD CONSTRAINT "newborn_outcomes_birth_event_id_fkey" FOREIGN KEY ("birth_event_id") REFERENCES "birth_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "newborn_outcomes" ADD CONSTRAINT "newborn_outcomes_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_reports" ADD CONSTRAINT "birth_reports_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_reports" ADD CONSTRAINT "birth_reports_birth_event_id_fkey" FOREIGN KEY ("birth_event_id") REFERENCES "birth_events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "birth_reports" ADD CONSTRAINT "birth_reports_newborn_outcome_id_fkey" FOREIGN KEY ("newborn_outcome_id") REFERENCES "newborn_outcomes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profile_proposals" ADD CONSTRAINT "child_profile_proposals_newborn_outcome_id_fkey" FOREIGN KEY ("newborn_outcome_id") REFERENCES "newborn_outcomes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profile_proposals" ADD CONSTRAINT "child_profile_proposals_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profiles" ADD CONSTRAINT "child_profiles_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profiles" ADD CONSTRAINT "child_profiles_newborn_outcome_id_fkey" FOREIGN KEY ("newborn_outcome_id") REFERENCES "newborn_outcomes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profile_entries" ADD CONSTRAINT "child_profile_entries_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_profile_entries" ADD CONSTRAINT "child_profile_entries_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_child_resolutions" ADD CONSTRAINT "duplicate_child_resolutions_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_child_resolutions" ADD CONSTRAINT "duplicate_child_resolutions_matched_child_id_fkey" FOREIGN KEY ("matched_child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_child_resolutions" ADD CONSTRAINT "duplicate_child_resolutions_matched_proposal_id_fkey" FOREIGN KEY ("matched_proposal_id") REFERENCES "child_profile_proposals"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "duplicate_child_resolutions" ADD CONSTRAINT "duplicate_child_resolutions_created_child_id_fkey" FOREIGN KEY ("created_child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_lifecycle_history" ADD CONSTRAINT "child_lifecycle_history_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "child_lifecycle_history" ADD CONSTRAINT "child_lifecycle_history_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "immunization_administrations" ADD CONSTRAINT "immunization_administrations_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "immunization_administrations" ADD CONSTRAINT "immunization_administrations_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_measurements" ADD CONSTRAINT "growth_measurements_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "growth_measurements" ADD CONSTRAINT "growth_measurements_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "child_profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_creator_user_id_fkey" FOREIGN KEY ("creator_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_creating_clinic_id_fkey" FOREIGN KEY ("creating_clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_source_entry_id_fkey" FOREIGN KEY ("source_entry_id") REFERENCES "record_entries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_plans" ADD CONSTRAINT "reminder_plans_superseded_by_plan_id_fkey" FOREIGN KEY ("superseded_by_plan_id") REFERENCES "reminder_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_preferences" ADD CONSTRAINT "reminder_preferences_mother_id_fkey" FOREIGN KEY ("mother_id") REFERENCES "mothers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reminder_delivery_attempts" ADD CONSTRAINT "reminder_delivery_attempts_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "reminder_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mother_completions" ADD CONSTRAINT "mother_completions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "reminder_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_attendances" ADD CONSTRAINT "clinic_attendances_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "reminder_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_attendances" ADD CONSTRAINT "clinic_attendances_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clinic_attendances" ADD CONSTRAINT "clinic_attendances_recorded_by_staff_id_fkey" FOREIGN KEY ("recorded_by_staff_id") REFERENCES "clinic_staff_identities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinic_facilities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
