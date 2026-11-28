import "dotenv/config";
import { randomUUID } from "node:crypto";
import { Pool, type PoolClient } from "pg";
import { afterAll, describe, expect, it } from "vitest";

const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DIRECT_URL or DATABASE_URL must be set to run DB constraint tests");
}

const pool = new Pool({ connectionString });

const EXPECTED_TABLES: ReadonlyArray<string> = [
  "user_accounts",
  "auth_tokens",
  "user_sessions",
  "mothers",
  "clinic_facilities",
  "clinic_staff_identities",
  "staff_login_status_history",
  "clinic_relationships",
  "clinic_relationship_state_history",
  "record_access_grants",
  "record_access_grant_state_history",
  "in_app_notifications",
  "record_entries",
  "correction_requests",
  "verification_events",
  "maternal_obstetric_entries",
  "pregnancy_episodes",
  "pregnancy_dating_entries",
  "pregnancy_state_history",
  "anc_contacts",
  "birth_events",
  "newborn_outcomes",
  "birth_reports",
  "child_profile_proposals",
  "child_profiles",
  "child_profile_entries",
  "duplicate_child_resolutions",
  "child_lifecycle_history",
  "immunization_administrations",
  "growth_measurements",
  "reminder_plans",
  "reminder_preferences",
  "reminder_delivery_attempts",
  "mother_completions",
  "clinic_attendances",
  "audit_events",
];

function getPgErrorCode(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const { code } = error as { code: unknown };
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

async function expectQueryToFail(
  client: PoolClient,
  savepointName: string,
  sql: string,
  params: ReadonlyArray<unknown>,
  expectedCode?: string,
): Promise<void> {
  await client.query(`SAVEPOINT ${savepointName}`);
  let caught: unknown;
  try {
    await client.query(sql, [...params]);
  } catch (error: unknown) {
    caught = error;
  } finally {
    await client.query(`ROLLBACK TO SAVEPOINT ${savepointName}`);
    await client.query(`RELEASE SAVEPOINT ${savepointName}`);
  }
  expect(caught).toBeDefined();
  if (expectedCode !== undefined) {
    expect(getPgErrorCode(caught)).toBe(expectedCode);
  }
}

describe("database schema, constraints, and immutability triggers", () => {
  afterAll(async () => {
    await pool.end();
  });

  it("contains all 36 expected tables in the public schema", async () => {
    const result = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );

    const existingTables = new Set(result.rows.map((row) => row.table_name));
    const missingTables = EXPECTED_TABLES.filter((name) => !existingTables.has(name));

    expect(EXPECTED_TABLES).toHaveLength(36);
    expect(missingTables).toEqual([]);
  });

  it("enforces immutability triggers, partial unique indexes, and CHECK constraints", async () => {
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      const motherUserId = randomUUID();
      const motherId = randomUUID();
      const auditEventId = randomUUID();
      const pregnancyId = randomUUID();
      const entryId = randomUUID();
      const firstCorrectionEntryId = randomUUID();
      const ancContactId = randomUUID();
      const reminderPlanId = randomUUID();
      const firstSentAttemptId = randomUUID();

      await client.query(
        `INSERT INTO user_accounts (id, email, password_hash, role)
         VALUES ($1, $2, $3, 'MOTHER')`,
        [motherUserId, `synthetic-test-${motherUserId}@example.invalid`, "synthetic-hash"],
      );

      await client.query(
        `INSERT INTO mothers (id, user_id, full_name, date_of_birth)
         VALUES ($1, $2, $3, $4)`,
        [motherId, motherUserId, "Synthetic Mother", "1996-04-12"],
      );

      // 1. audit_events: UPDATE and DELETE must fail
      await client.query(
        `INSERT INTO audit_events (id, actor_user_id, actor_role, action_type, target_type, target_id, outcome)
         VALUES ($1, $2, 'MOTHER', 'TEST_ACTION', 'MOTHER', $3, 'SUCCESS')`,
        [auditEventId, motherUserId, motherId],
      );

      await expectQueryToFail(
        client,
        "sp_audit_update",
        `UPDATE audit_events SET action_type = 'MUTATED' WHERE id = $1`,
        [auditEventId],
      );

      await expectQueryToFail(
        client,
        "sp_audit_delete",
        `DELETE FROM audit_events WHERE id = $1`,
        [auditEventId],
      );

      // 2. pregnancy_episodes: second ACTIVE row for the same mother must fail (23505)
      await client.query(
        `INSERT INTO pregnancy_episodes (id, mother_id, current_state)
         VALUES ($1, $2, 'ACTIVE')`,
        [pregnancyId, motherId],
      );

      await expectQueryToFail(
        client,
        "sp_second_active_pregnancy",
        `INSERT INTO pregnancy_episodes (id, mother_id, current_state)
         VALUES ($1, $2, 'ACTIVE')`,
        [randomUUID(), motherId],
        "23505",
      );

      // 3. record_entries: UPDATE/DELETE fail; blank correction_reason fails (23514);
      //    two direct corrections to the same predecessor fail (23505)
      await client.query(
        `INSERT INTO record_entries (
           id, record_type, target_type, target_id, origin, author_user_id, event_date
         )
         VALUES ($1, 'ANC_CONTACT', 'PREGNANCY', $2, 'MOTHER_REPORTED', $3, $4)`,
        [entryId, pregnancyId, motherUserId, "2026-06-01"],
      );

      await expectQueryToFail(
        client,
        "sp_record_entry_update",
        `UPDATE record_entries SET event_date = '2026-06-02' WHERE id = $1`,
        [entryId],
      );

      await expectQueryToFail(
        client,
        "sp_record_entry_delete",
        `DELETE FROM record_entries WHERE id = $1`,
        [entryId],
      );

      await expectQueryToFail(
        client,
        "sp_blank_correction_reason",
        `INSERT INTO record_entries (
           id, record_type, target_type, target_id, origin, author_user_id,
           predecessor_entry_id, event_date, correction_reason
         )
         VALUES ($1, 'ANC_CONTACT', 'PREGNANCY', $2, 'MOTHER_REPORTED', $3, $4, $5, $6)`,
        [randomUUID(), pregnancyId, motherUserId, entryId, "2026-06-02", "   "],
        "23514",
      );

      await client.query(
        `INSERT INTO record_entries (
           id, record_type, target_type, target_id, origin, author_user_id,
           predecessor_entry_id, event_date, correction_reason
         )
         VALUES ($1, 'ANC_CONTACT', 'PREGNANCY', $2, 'MOTHER_REPORTED', $3, $4, $5, $6)`,
        [
          firstCorrectionEntryId,
          pregnancyId,
          motherUserId,
          entryId,
          "2026-06-02",
          "Corrected contact date",
        ],
      );

      await expectQueryToFail(
        client,
        "sp_duplicate_predecessor_correction",
        `INSERT INTO record_entries (
           id, record_type, target_type, target_id, origin, author_user_id,
           predecessor_entry_id, event_date, correction_reason
         )
         VALUES ($1, 'ANC_CONTACT', 'PREGNANCY', $2, 'MOTHER_REPORTED', $3, $4, $5, $6)`,
        [
          randomUUID(),
          pregnancyId,
          motherUserId,
          entryId,
          "2026-06-03",
          "Duplicate direct correction",
        ],
        "23505",
      );

      // 4. anc_contacts: MOTHER_REPORTED with bp_systolic fails (23514);
      //    valid 3-field MOTHER_REPORTED row rejects clinical edits & DELETE,
      //    but allows flipping is_current from true to false
      await expectQueryToFail(
        client,
        "sp_mother_reported_clinical_field",
        `INSERT INTO anc_contacts (
           id, entry_id, pregnancy_id, origin, contact_number, contact_date, bp_systolic
         )
         VALUES ($1, $2, $3, 'MOTHER_REPORTED', 1, $4, 120)`,
        [randomUUID(), entryId, pregnancyId, "2026-06-01"],
        "23514",
      );

      await client.query(
        `INSERT INTO anc_contacts (
           id, entry_id, pregnancy_id, origin, contact_number, contact_date, next_visit_date
         )
         VALUES ($1, $2, $3, 'MOTHER_REPORTED', 1, $4, $5)`,
        [ancContactId, entryId, pregnancyId, "2026-06-01", "2026-07-01"],
      );

      await expectQueryToFail(
        client,
        "sp_anc_clinical_edit",
        `UPDATE anc_contacts SET bp_systolic = 118 WHERE id = $1`,
        [ancContactId],
      );

      await expectQueryToFail(
        client,
        "sp_anc_delete",
        `DELETE FROM anc_contacts WHERE id = $1`,
        [ancContactId],
      );

      const ancUpdateResult = await client.query<{ is_current: boolean }>(
        `UPDATE anc_contacts SET is_current = false WHERE id = $1 RETURNING is_current`,
        [ancContactId],
      );
      expect(ancUpdateResult.rows[0]?.is_current).toBe(false);

      // 5. reminder_delivery_attempts: second SENT row for same (plan_id, channel) fails (23505)
      await client.query(
        `INSERT INTO reminder_plans (
           id, mother_id, creator_user_id, target_type, target_id,
           title, visit_scheduled_for, notify_at
         )
         VALUES ($1, $2, $3, 'PREGNANCY', $4, $5, $6, $7)`,
        [
          reminderPlanId,
          motherId,
          motherUserId,
          pregnancyId,
          "Synthetic ANC reminder",
          "2026-07-01T09:00:00Z",
          "2026-06-30T09:00:00Z",
        ],
      );

      await client.query(
        `INSERT INTO reminder_delivery_attempts (
           id, plan_id, channel, idempotency_key, delivery_state, attempt_number
         )
         VALUES ($1, $2, 'IN_APP', $3, 'SENT', 1)`,
        [firstSentAttemptId, reminderPlanId, `idem-1-${reminderPlanId}`],
      );

      await expectQueryToFail(
        client,
        "sp_second_sent_delivery",
        `INSERT INTO reminder_delivery_attempts (
           id, plan_id, channel, idempotency_key, delivery_state, attempt_number
         )
         VALUES ($1, $2, 'IN_APP', $3, 'SENT', 2)`,
        [randomUUID(), reminderPlanId, `idem-2-${reminderPlanId}`],
        "23505",
      );
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  }, 30_000);
});
