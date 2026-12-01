import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as recordChildDeathPost } from "@/app/api/children/[id]/death/route";
import { POST as createChildImmunizationPost } from "@/app/api/children/[id]/immunizations/route";
import { POST as createChildPost } from "@/app/api/children/route";
import { GET as getClinicChildGet } from "@/app/api/clinic/children/[id]/route";
import { POST as createClinicEntryPost } from "@/app/api/clinic/entries/route";
import { GET as getClinicPregnancyGet } from "@/app/api/clinic/pregnancies/[id]/route";
import { POST as decideRelationshipPost } from "@/app/api/clinic/relationships/[id]/decision/route";
import { POST as createGrantPost } from "@/app/api/grants/route";
import { POST as correctMotherEntryPost } from "@/app/api/mother/entries/[entryId]/correct/route";
import {
  GET as getMotherObstetricGet,
  POST as recordMotherObstetricPost,
} from "@/app/api/mother/obstetric/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as createRelationshipPost } from "@/app/api/relationships/route";
import { POST as createReminderPost } from "@/app/api/reminders/route";
import {
  ChildState,
  RecordOrigin,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { SHARING_NOTICE_VERSION } from "@/lib/clinic-access";
import { todayInNairobi } from "@/lib/clock";
import { hashPassword, hashToken } from "@/lib/crypto";
import { en } from "@/lib/i18n";
import { formatDateOnly, parseIsoDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/session";

const BASE_URL = "http://localhost:3000";

function addDaysToIsoDate(isoDate: string, deltaDays: number): string {
  const base = parseIsoDateOnly(isoDate);
  if (!base) {
    throw new Error(`Invalid ISO date: ${isoDate}`);
  }
  const shifted = new Date(base.getTime() + deltaDays * 24 * 60 * 60 * 1000);
  return formatDateOnly(shifted);
}

function authRequest(
  path: string,
  method: "GET" | "POST" | "PATCH",
  cookieToken: string,
  body?: Record<string, unknown>,
): Request {
  const headers: Record<string, string> = {
    cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
    origin: BASE_URL,
  };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }

  return new Request(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("MS-033 help copy exclusions", () => {
  it("contains plain-English guidance with zero emergency numbers or clinical advice", () => {
    const allHelpText = Object.values(en.help).join(" ").toLowerCase();
    expect(allHelpText).not.toMatch(/\b(999|112|911)\b/);
    expect(allHelpText).not.toContain("danger sign");
    expect(allHelpText).not.toContain("vaginal bleeding");
    expect(allHelpText).toContain("does not provide medical advice");
  });
});

describe("spec polish integration: M-007 obstetric summary, AC-21 child-only exclusion, and F-07 mother corrections", () => {
  const testMotherEmail = `test.polish.${randomUUID()}@demo.momhaven.test`;
  let motherUserId = "";
  let motherId = "";
  let motherToken = "";

  let clinic1Id = "";
  let adminKiberaToken = "";
  let clinicianDavidToken = "";

  const createdSessionHashes: string[] = [];
  const originalSyntheticMode = process.env.SYNTHETIC_MODE;

  async function issueTrackedSession(userId: string): Promise<string> {
    const session = await createSession(userId);
    createdSessionHashes.push(hashToken(session.rawToken));
    return session.rawToken;
  }

  beforeAll(async () => {
    if (!process.env.SYNTHETIC_MODE) {
      process.env.SYNTHETIC_MODE = "true";
    }

    const [adminKibera, clinicianDavid, clinic1] = await Promise.all([
      prisma.userAccount.findUnique({
        where: { email: "admin.kibera@demo.momhaven.test" },
      }),
      prisma.userAccount.findUnique({
        where: { email: "clinician.david@demo.momhaven.test" },
      }),
      prisma.clinicFacility.findFirst({
        where: { kmhfrCode: "SYN-10001" },
      }),
    ]);

    if (!adminKibera || !clinicianDavid || !clinic1) {
      throw new Error(
        "Seeded synthetic clinics/staff must exist before running spec-polish.test.ts",
      );
    }

    clinic1Id = clinic1.id;

    const passwordHash = await hashPassword("SyntheticPolish2026!");
    const motherUser = await prisma.userAccount.create({
      data: {
        email: testMotherEmail,
        passwordHash,
        role: UserRole.MOTHER,
        emailVerifiedAt: new Date(),
        isActive: true,
      },
    });
    motherUserId = motherUser.id;

    const mother = await prisma.mother.create({
      data: {
        userId: motherUser.id,
        fullName: "Synthetic Polish Mother",
        dateOfBirth: new Date("1994-06-20T00:00:00.000Z"),
      },
    });
    motherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    [motherToken, adminKiberaToken, clinicianDavidToken] = await Promise.all([
      issueTrackedSession(motherUser.id),
      issueTrackedSession(adminKibera.id),
      issueTrackedSession(clinicianDavid.id),
    ]);
  }, 30_000);

  afterAll(async () => {
    if (originalSyntheticMode === undefined) {
      delete process.env.SYNTHETIC_MODE;
    } else {
      process.env.SYNTHETIC_MODE = originalSyntheticMode;
    }

    if (createdSessionHashes.length > 0) {
      await prisma.userSession.deleteMany({
        where: { tokenHash: { in: createdSessionHashes } },
      });
    }
    if (motherId) {
      await prisma.reminderPreference.deleteMany({
        where: { motherId },
      });
    }
    if (motherUserId) {
      await prisma.userAccount.update({
        where: { id: motherUserId },
        data: { isActive: false },
      });
    }

    await prisma.$disconnect();
  }, 30_000);

  it(
    "enforces M-007 obstetric summary, AC-21 child-only exclusion, and F-07 mother corrections without restoring cancelled reminders",
    async () => {
      const todayIso = todayInNairobi();
      const childDobIso = addDaysToIsoDate(todayIso, -180);
      const lmpIso = addDaysToIsoDate(todayIso, -90);
      const futureVisitIso = addDaysToIsoDate(todayIso, 14);

      // 1. M-007: Mother records initial gravida & parity
      const initialObsRes = await recordMotherObstetricPost(
        authRequest("/api/mother/obstetric", "POST", motherToken, {
          gravida: 2,
          parity: 1,
        }),
      );
      expect(initialObsRes.status).toBe(201);
      const initialObsJson = (await initialObsRes.json()) as {
        data: {
          entry: {
            entryId: string;
            gravida: number;
            parity: number;
            predecessorEntryId: string | null;
          };
        };
      };
      expect(initialObsJson.data.entry.gravida).toBe(2);
      expect(initialObsJson.data.entry.parity).toBe(1);
      expect(initialObsJson.data.entry.predecessorEntryId).toBeNull();
      const firstObsEntryId = initialObsJson.data.entry.entryId;

      // Updating obstetric summary without correctionReason fails with 400
      const missingReasonRes = await recordMotherObstetricPost(
        authRequest("/api/mother/obstetric", "POST", motherToken, {
          gravida: 3,
          parity: 2,
        }),
      );
      expect(missingReasonRes.status).toBe(400);

      // Updating obstetric summary with correctionReason creates linked entry
      const updatedObsRes = await recordMotherObstetricPost(
        authRequest("/api/mother/obstetric", "POST", motherToken, {
          gravida: 3,
          parity: 2,
          correctionReason: "Updated after reviewing clinic booklet",
        }),
      );
      expect(updatedObsRes.status).toBe(201);
      const updatedObsJson = (await updatedObsRes.json()) as {
        data: {
          entry: {
            entryId: string;
            gravida: number;
            parity: number;
            predecessorEntryId: string | null;
          };
        };
      };
      expect(updatedObsJson.data.entry.gravida).toBe(3);
      expect(updatedObsJson.data.entry.parity).toBe(2);
      expect(updatedObsJson.data.entry.predecessorEntryId).toBe(
        firstObsEntryId,
      );

      // Verify GET /api/mother/obstetric returns current + preserved history
      const getObsRes = await getMotherObstetricGet(
        authRequest("/api/mother/obstetric", "GET", motherToken),
      );
      expect(getObsRes.status).toBe(200);
      const getObsJson = (await getObsRes.json()) as {
        data: {
          current: {
            entryId: string;
            gravida: number;
            parity: number;
            origin: RecordOrigin;
          } | null;
          history: Array<{ entryId: string; isCurrent: boolean }>;
        };
      };
      expect(getObsJson.data.current?.gravida).toBe(3);
      expect(getObsJson.data.current?.parity).toBe(2);
      expect(getObsJson.data.current?.origin).toBe(
        RecordOrigin.MOTHER_REPORTED,
      );
      expect(getObsJson.data.history.length).toBe(2);
      const oldObsHistory = getObsJson.data.history.find(
        (h) => h.entryId === firstObsEntryId,
      );
      expect(oldObsHistory?.isCurrent).toBe(false);

      // 2. Create pregnancy & child, connect and grant both to Clinic 1
      const pregRes = await createPregnancyPost(
        authRequest("/api/pregnancies", "POST", motherToken, {
          lmpDate: lmpIso,
        }),
      );
      expect(pregRes.status).toBe(201);
      const pregJson = (await pregRes.json()) as {
        data: { pregnancy: { id: string } };
      };
      const pregnancyId = pregJson.data.pregnancy.id;

      const childRes = await createChildPost(
        authRequest("/api/children", "POST", motherToken, {
          fullName: "Baby Amani",
          sex: "FEMALE",
          dateOfBirth: childDobIso,
        }),
      );
      expect(childRes.status).toBe(201);
      const childJson = (await childRes.json()) as {
        data: { childProfile: { id: string } };
      };
      const childId = childJson.data.childProfile.id;

      const relRes = await createRelationshipPost(
        authRequest("/api/relationships", "POST", motherToken, {
          clinicId: clinic1Id,
        }),
      );
      expect(relRes.status).toBe(201);
      const relJson = (await relRes.json()) as {
        data: { relationship: { id: string } };
      };
      const relationshipId = relJson.data.relationship.id;

      const approveRes = await decideRelationshipPost(
        authRequest(
          `/api/clinic/relationships/${relationshipId}/decision`,
          "POST",
          adminKiberaToken,
          { decision: "APPROVED" },
        ),
        { params: Promise.resolve({ id: relationshipId }) },
      );
      expect(approveRes.status).toBe(200);

      const grantPregRes = await createGrantPost(
        authRequest("/api/grants", "POST", motherToken, {
          relationshipId,
          targetType: "PREGNANCY",
          targetId: pregnancyId,
          sharingNoticeAcknowledged: true,
          sharingNoticeVersion: SHARING_NOTICE_VERSION,
        }),
      );
      expect(grantPregRes.status).toBe(201);

      const grantChildRes = await createGrantPost(
        authRequest("/api/grants", "POST", motherToken, {
          relationshipId,
          targetType: "CHILD",
          targetId: childId,
          sharingNoticeAcknowledged: true,
          sharingNoticeVersion: SHARING_NOTICE_VERSION,
        }),
      );
      expect(grantChildRes.status).toBe(201);

      // Clinic pregnancy view includes obstetricSummary (gravida: 3, parity: 2)
      const clinicPregRes = await getClinicPregnancyGet(
        authRequest(
          `/api/clinic/pregnancies/${pregnancyId}`,
          "GET",
          clinicianDavidToken,
        ),
        { params: Promise.resolve({ id: pregnancyId }) },
      );
      expect(clinicPregRes.status).toBe(200);
      const clinicPregJson = (await clinicPregRes.json()) as {
        data: {
          obstetricSummary: {
            gravida: number;
            parity: number;
            origin: RecordOrigin;
          } | null;
        };
      };
      expect(clinicPregJson.data.obstetricSummary).not.toBeNull();
      expect(clinicPregJson.data.obstetricSummary?.gravida).toBe(3);
      expect(clinicPregJson.data.obstetricSummary?.parity).toBe(2);
      expect(clinicPregJson.data.obstetricSummary?.origin).toBe(
        RecordOrigin.MOTHER_REPORTED,
      );

      // 3. AC-21: Clinic child view MUST NOT expose obstetricSummary, gravida, or parity
      const clinicChildRes = await getClinicChildGet(
        authRequest(
          `/api/clinic/children/${childId}`,
          "GET",
          clinicianDavidToken,
        ),
        { params: Promise.resolve({ id: childId }) },
      );
      expect(clinicChildRes.status).toBe(200);
      const clinicChildRawText = await clinicChildRes.text();
      expect(clinicChildRawText).not.toContain("obstetricSummary");
      expect(clinicChildRawText).not.toContain("gravida");
      expect(clinicChildRawText).not.toContain("parity");

      // 4. F-07: Clinic creates a CLINIC_RECORDED immunization; mother cannot directly correct it (403)
      const clinicImmRes = await createClinicEntryPost(
        authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
          recordType: "IMMUNIZATION",
          childId,
          antigen: "BCG",
          doseLabel: "Birth dose",
          dateGiven: childDobIso,
        }),
      );
      expect(clinicImmRes.status).toBe(201);
      const clinicImmJson = (await clinicImmRes.json()) as {
        data: { entryId: string };
      };
      const clinicImmEntryId = clinicImmJson.data.entryId;

      const motherTryClinicCorrectRes = await correctMotherEntryPost(
        authRequest(
          `/api/mother/entries/${clinicImmEntryId}/correct`,
          "POST",
          motherToken,
          {
            correctionReason: "Trying to edit clinic entry directly",
            payload: {
              antigen: "BCG",
              doseLabel: "Dose 1",
              dateGiven: childDobIso,
              nextVisitDate: null,
            },
          },
        ),
        { params: Promise.resolve({ entryId: clinicImmEntryId }) },
      );
      expect(motherTryClinicCorrectRes.status).toBe(403);

      // Mother creates her own MOTHER_REPORTED immunization and corrects it via linked correction
      const motherImmRes = await createChildImmunizationPost(
        authRequest(
          `/api/children/${childId}/immunizations`,
          "POST",
          motherToken,
          {
            antigen: "PENTAVALENT",
            doseLabel: "Dose 1",
            dateGiven: addDaysToIsoDate(childDobIso, 42),
          },
        ),
        { params: Promise.resolve({ id: childId }) },
      );
      expect(motherImmRes.status).toBe(201);
      const motherImmJson = (await motherImmRes.json()) as {
        data: { immunization: { entryId: string } };
      };
      const motherImmEntryId = motherImmJson.data.immunization.entryId;

      const motherImmCorrRes = await correctMotherEntryPost(
        authRequest(
          `/api/mother/entries/${motherImmEntryId}/correct`,
          "POST",
          motherToken,
          {
            correctionReason: "Corrected dose label from booklet",
            payload: {
              antigen: "PENTAVALENT",
              doseLabel: "Dose 1 (6 weeks)",
              dateGiven: addDaysToIsoDate(childDobIso, 42),
              nextVisitDate: null,
            },
          },
        ),
        { params: Promise.resolve({ entryId: motherImmEntryId }) },
      );
      expect(motherImmCorrRes.status).toBe(201);
      const motherImmCorrJson = (await motherImmCorrRes.json()) as {
        data: {
          entryId: string;
          predecessorEntryId: string;
          verificationStatus: string;
        };
      };
      expect(motherImmCorrJson.data.predecessorEntryId).toBe(motherImmEntryId);
      expect(motherImmCorrJson.data.verificationStatus).toBe("NOT_APPLICABLE");

      // Re-correcting an already superseded entry returns 409
      const supersededRes = await correctMotherEntryPost(
        authRequest(
          `/api/mother/entries/${motherImmEntryId}/correct`,
          "POST",
          motherToken,
          {
            correctionReason: "Duplicate correction on old version",
            payload: {
              antigen: "PENTAVALENT",
              doseLabel: "Dose 1 again",
              dateGiven: addDaysToIsoDate(childDobIso, 42),
              nextVisitDate: null,
            },
          },
        ),
        { params: Promise.resolve({ entryId: motherImmEntryId }) },
      );
      expect(supersededRes.status).toBe(409);

      // 5. F-07 Child death reversal: cancelled child reminder MUST NOT be restored
      const childRemRes = await createReminderPost(
        authRequest("/api/reminders", "POST", motherToken, {
          targetType: "CHILD",
          targetId: childId,
          title: "Child 6-month growth checkup",
          visitScheduledFor: `${futureVisitIso}T10:00:00+03:00`,
        }),
      );
      expect(childRemRes.status).toBe(201);
      const childRemJson = (await childRemRes.json()) as {
        data: { reminder: { id: string } };
      };
      const childReminderId = childRemJson.data.reminder.id;

      const deathRes = await recordChildDeathPost(
        authRequest(`/api/children/${childId}/death`, "POST", motherToken, {
          effectiveDate: todayIso,
        }),
        { params: Promise.resolve({ id: childId }) },
      );
      expect(deathRes.status).toBe(200);
      const deathJson = (await deathRes.json()) as {
        data: { childState: ChildState; entryId: string };
      };
      expect(deathJson.data.childState).toBe(ChildState.DECEASED);
      const deathEntryId = deathJson.data.entryId;

      // Confirm reminder was cancelled upon death
      const reminderAfterDeath = await prisma.reminderPlan.findUnique({
        where: { id: childReminderId },
        select: { state: true },
      });
      expect(reminderAfterDeath?.state).toBe(ReminderPlanState.CANCELLED);

      // Mother reverses her own MOTHER_REPORTED death entry back to ACTIVE
      const reverseRes = await correctMotherEntryPost(
        authRequest(
          `/api/mother/entries/${deathEntryId}/correct`,
          "POST",
          motherToken,
          {
            correctionReason: "Recorded in error",
            payload: {
              state: "ACTIVE",
              effectiveDate: todayIso,
            },
          },
        ),
        { params: Promise.resolve({ entryId: deathEntryId }) },
      );
      expect(reverseRes.status).toBe(201);
      const reverseJson = (await reverseRes.json()) as {
        data: {
          entryId: string;
          predecessorEntryId: string;
          verificationStatus: string;
        };
      };
      expect(reverseJson.data.predecessorEntryId).toBe(deathEntryId);
      expect(reverseJson.data.verificationStatus).toBe("NOT_APPLICABLE");

      // Original DECEASED lifecycle entry is preserved (isCurrent = false), child is ACTIVE, reminder STAYS CANCELLED
      const [updatedChild, deathHistoryRow, reversalHistoryRow, reminderAfterReversal] =
        await Promise.all([
          prisma.childProfile.findUnique({
            where: { id: childId },
            select: { currentState: true },
          }),
          prisma.childLifecycleHistory.findUnique({
            where: { entryId: deathEntryId },
            select: { state: true, isCurrent: true },
          }),
          prisma.childLifecycleHistory.findUnique({
            where: { entryId: reverseJson.data.entryId },
            select: { state: true, isCurrent: true },
          }),
          prisma.reminderPlan.findUnique({
            where: { id: childReminderId },
            select: { state: true },
          }),
        ]);

      expect(updatedChild?.currentState).toBe(ChildState.ACTIVE);
      expect(deathHistoryRow?.state).toBe(ChildState.DECEASED);
      expect(deathHistoryRow?.isCurrent).toBe(false);
      expect(reversalHistoryRow?.state).toBe(ChildState.ACTIVE);
      expect(reversalHistoryRow?.isCurrent).toBe(true);
      expect(reminderAfterReversal?.state).toBe(ReminderPlanState.CANCELLED);
    },
    90_000,
  );
});
