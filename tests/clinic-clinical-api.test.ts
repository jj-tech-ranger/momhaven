import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as createChildPost } from "@/app/api/children/route";
import { GET as getClinicChildGet } from "@/app/api/clinic/children/[id]/route";
import { GET as listClinicCorrectionRequestsGet } from "@/app/api/clinic/correction-requests/route";
import { POST as correctClinicEntryPost } from "@/app/api/clinic/entries/[entryId]/correct/route";
import { POST as verifyClinicEntryPost } from "@/app/api/clinic/entries/[entryId]/verify/route";
import { POST as createClinicEntryPost } from "@/app/api/clinic/entries/route";
import { GET as listGrantedRecordsGet } from "@/app/api/clinic/granted-records/route";
import { GET as getClinicPregnancyGet } from "@/app/api/clinic/pregnancies/[id]/route";
import { POST as decideRelationshipPost } from "@/app/api/clinic/relationships/[id]/decision/route";
import { POST as createCorrectionRequestPost } from "@/app/api/correction-requests/route";
import { POST as createGrantPost } from "@/app/api/grants/route";
import { POST as createMotherAncPost } from "@/app/api/pregnancies/[id]/anc/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as createRelationshipPost } from "@/app/api/relationships/route";
import {
  AuditOutcome,
  CorrectionRequestState,
  RecordOrigin,
  UserRole,
} from "@/generated/prisma/client";
import { SHARING_NOTICE_VERSION } from "@/lib/clinic-access";
import { todayInNairobi } from "@/lib/clock";
import { hashPassword, hashToken } from "@/lib/crypto";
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
  method: "GET" | "POST",
  cookieToken: string,
  body?: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Request {
  const headers: Record<string, string> = {
    cookie: `${SESSION_COOKIE_NAME}=${cookieToken}`,
    origin: BASE_URL,
    ...extraHeaders,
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

describe("clinic clinical APIs, audit fault-injection, verification, corrections, and AC-21", () => {
  const testMotherEmail = `test.clinical.${randomUUID()}@momhaven.test`;
  let motherUserId = "";
  let motherId = "";
  let motherToken = "";

  let clinic1Id = "";
  let clinic2Id = "";
  let adminKiberaToken = "";
  let nurseAminaToken = "";
  let clinicianDavidToken = "";
  let adminKisumuToken = "";
  let nurseGraceToken = "";
  let grantedPregnancyId = "";

  const createdSessionHashes: string[] = [];
  const originalFaultSecret = process.env.TEST_FAULT_SECRET;
  let activeFaultSecret = "";

  async function issueTrackedSession(userId: string): Promise<string> {
    const session = await createSession(userId);
    createdSessionHashes.push(hashToken(session.rawToken));
    return session.rawToken;
  }

  beforeAll(async () => {
    if (!process.env.TEST_FAULT_SECRET) {
      process.env.TEST_FAULT_SECRET = `test-fault-${randomUUID()}`;
    }
    activeFaultSecret = process.env.TEST_FAULT_SECRET;

    // Look up seeded clinics and staff accounts
    const [clinic1, clinic2] = await Promise.all([
      prisma.clinicFacility.findFirst({
        where: {
          isSeeded: true,
          name: { startsWith: "Kibera Community Health Centre" },
        },
        include: {
          staffIdentities: {
            where: { isActive: true },
            select: { userId: true, fullName: true },
          },
        },
      }),
      prisma.clinicFacility.findFirst({
        where: {
          isSeeded: true,
          name: { startsWith: "Kisumu West MCH Clinic" },
        },
        include: {
          staffIdentities: {
            where: { isActive: true },
            select: { userId: true, fullName: true },
          },
        },
      }),
    ]);

    const nurseAmina = clinic1?.staffIdentities.find(
      (s) => s.fullName === "Amina Ochieng",
    );
    const clinicianDavid = clinic1?.staffIdentities.find(
      (s) => s.fullName === "David Kamau",
    );
    const nurseGrace = clinic2?.staffIdentities.find(
      (s) => s.fullName === "Grace Wanjiku",
    );

    if (!clinic1 || !clinic2 || !nurseAmina || !clinicianDavid || !nurseGrace) {
      throw new Error(
        "Seeded partner clinics and staff must exist before running clinic-clinical-api.test.ts",
      );
    }

    clinic1Id = clinic1.id;
    clinic2Id = clinic2.id;

    // Create temporary test mother
    const passwordHash = await hashPassword("ClinicalTest2026!");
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
        fullName: "Wambui Clinical Test Mother",
        dateOfBirth: new Date("1996-05-20T00:00:00.000Z"),
        phone: "+254700000123",
      },
    });
    motherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    [
      motherToken,
      adminKiberaToken,
      nurseAminaToken,
      clinicianDavidToken,
      adminKisumuToken,
      nurseGraceToken,
    ] = await Promise.all([
      issueTrackedSession(motherUser.id),
      issueTrackedSession(clinic1.accountHolderUserId),
      issueTrackedSession(nurseAmina.userId),
      issueTrackedSession(clinicianDavid.userId),
      issueTrackedSession(clinic2.accountHolderUserId),
      issueTrackedSession(nurseGrace.userId),
    ]);
  }, 30_000);

  afterAll(async () => {
    if (originalFaultSecret === undefined) {
      delete process.env.TEST_FAULT_SECRET;
    } else {
      process.env.TEST_FAULT_SECRET = originalFaultSecret;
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
  });

  it("enforces clinic grants, role boundaries, AC-10 audit fault rollback, AC-11/14/15 verification & corrections, and AC-21 child-only scope", async () => {
    const todayIso = todayInNairobi();
    const lmpIso = addDaysToIsoDate(todayIso, -120);
    const fiveDaysAgoIso = addDaysToIsoDate(todayIso, -5);
    const threeDaysAgoIso = addDaysToIsoDate(todayIso, -3);
    const childDobIso = addDaysToIsoDate(todayIso, -90);

    // 1. Mother creates active pregnancy + mother-reported ANC contact #1
    const pregRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", motherToken, { lmpDate: lmpIso }),
    );
    expect(pregRes.status).toBe(201);
    const pregJson = (await pregRes.json()) as {
      data: { pregnancy: { id: string } };
    };
    const pregnancyId = pregJson.data.pregnancy.id;
    grantedPregnancyId = pregnancyId;

    const motherAncRes = await createMotherAncPost(
      authRequest(
        `/api/pregnancies/${pregnancyId}/anc`,
        "POST",
        motherToken,
        {
          contactNumber: 1,
          contactDate: fiveDaysAgoIso,
        },
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(motherAncRes.status).toBe(201);
    const motherAncJson = (await motherAncRes.json()) as {
      data: { ancContact: { entryId: string } };
    };
    const motherAncEntryId = motherAncJson.data.ancContact.entryId;

    // 2. Mother connects with Clinic 1; admin.kibera approves
    const rel1Res = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherToken, {
        clinicId: clinic1Id,
      }),
    );
    expect(rel1Res.status).toBe(201);
    const rel1Json = (await rel1Res.json()) as {
      data: { relationship: { id: string } };
    };
    const relationship1Id = rel1Json.data.relationship.id;

    const approve1Res = await decideRelationshipPost(
      authRequest(
        `/api/clinic/relationships/${relationship1Id}/decision`,
        "POST",
        adminKiberaToken,
        { decision: "APPROVED" },
      ),
      { params: Promise.resolve({ id: relationship1Id }) },
    );
    expect(approve1Res.status).toBe(200);

    // 3. BEFORE grant: GET /api/clinic/pregnancies/[id] returns neutral 403 + DENIED audit
    const preGrantRes = await getClinicPregnancyGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}`,
        "GET",
        adminKiberaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(preGrantRes.status).toBe(403);
    const preGrantJson = (await preGrantRes.json()) as {
      error: { message: string };
    };
    expect(preGrantJson.error.message).toBe("You do not have access to this.");

    const deniedAudit = await prisma.auditEvent.findFirst({
      where: {
        clinicId: clinic1Id,
        actionType: "CLINIC_PREGNANCY_VIEW",
        targetId: pregnancyId,
        outcome: AuditOutcome.DENIED,
      },
    });
    expect(deniedAudit).not.toBeNull();

    // 4. Mother grants pregnancy to Clinic 1
    const grantPreg1Res = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId: relationship1Id,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(grantPreg1Res.status).toBe(201);

    // Account holder (admin.kibera) can list and read granted pregnancy (200)
    const grantedListRes = await listGrantedRecordsGet(
      authRequest("/api/clinic/granted-records", "GET", adminKiberaToken),
    );
    expect(grantedListRes.status).toBe(200);
    const grantedListJson = (await grantedListRes.json()) as {
      data: { pregnancies: Array<{ pregnancyId: string }> };
    };
    expect(
      grantedListJson.data.pregnancies.some(
        (p) => p.pregnancyId === pregnancyId,
      ),
    ).toBe(true);

    const adminReadPregRes = await getClinicPregnancyGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}`,
        "GET",
        adminKiberaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(adminReadPregRes.status).toBe(200);

    // Account holder CANNOT create clinical entries (403)
    const adminWriteRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", adminKiberaToken, {
        recordType: "ANC_CONTACT",
        pregnancyId,
        contactNumber: 1,
        contactDate: threeDaysAgoIso,
      }),
    );
    expect(adminWriteRes.status).toBe(403);

    // 5. Fault-injection test (AC-10): GET and POST fail with 500 and persist zero rows
    const faultReadRes = await getClinicPregnancyGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}`,
        "GET",
        clinicianDavidToken,
        undefined,
        { "x-test-fault-secret": activeFaultSecret },
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(faultReadRes.status).toBe(500);

    const ancCountBeforeFault = await prisma.ancContact.count({
      where: { pregnancyId },
    });
    const faultWriteRes = await createClinicEntryPost(
      authRequest(
        "/api/clinic/entries",
        "POST",
        clinicianDavidToken,
        {
          recordType: "ANC_CONTACT",
          pregnancyId,
          contactNumber: 2,
          contactDate: threeDaysAgoIso,
        },
        { "x-test-fault-secret": activeFaultSecret },
      ),
    );
    expect(faultWriteRes.status).toBe(500);
    const ancCountAfterFault = await prisma.ancContact.count({
      where: { pregnancyId },
    });
    expect(ancCountAfterFault).toBe(ancCountBeforeFault);

    // 6. Non-verifier (clinician.david) records 11-field ANC contact with high BP (160/100)
    //    Verifies zero threshold flags and verificationStatus = UNVERIFIED
    const clinicAncRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "ANC_CONTACT",
        pregnancyId,
        contactNumber: 1,
        contactDate: threeDaysAgoIso,
        recordedGestation: "17 weeks",
        weightKg: 64.5,
        bpSystolic: 160,
        bpDiastolic: 100,
        hbGDl: 10.8,
        muacCm: 24.5,
        fundalHeightCm: 17.0,
        presentation: "Cephalic",
        lie: "Longitudinal",
        fetalHeartRate: 144,
        fetalMovement: true,
      }),
    );
    expect(clinicAncRes.status).toBe(201);
    const clinicAncJson = (await clinicAncRes.json()) as {
      data: {
        entryId: string;
        origin: RecordOrigin;
        verificationStatus: string;
        ancContact: Record<string, unknown>;
      };
    };
    const clinicAncEntryId = clinicAncJson.data.entryId;
    expect(clinicAncJson.data.origin).toBe(RecordOrigin.CLINIC_RECORDED);
    expect(clinicAncJson.data.verificationStatus).toBe("UNVERIFIED");
    expect(clinicAncJson.data.ancContact.bpSystolic).toBe(160);
    expect(clinicAncJson.data.ancContact.bpDiastolic).toBe(100);
    expect("alert" in clinicAncJson.data.ancContact).toBe(false);
    expect("thresholdFlag" in clinicAncJson.data.ancContact).toBe(false);
    expect("riskLevel" in clinicAncJson.data.ancContact).toBe(false);

    // Non-verifier cannot verify (403)
    const davidVerifyRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${clinicAncEntryId}/verify`,
        "POST",
        clinicianDavidToken,
        {},
      ),
      { params: Promise.resolve({ entryId: clinicAncEntryId }) },
    );
    expect(davidVerifyRes.status).toBe(403);

    // 7. Verifier (nurse.amina) verifies clinician.david's entry (200, VERIFIED)
    const aminaVerifyRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${clinicAncEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: clinicAncEntryId }) },
    );
    expect(aminaVerifyRes.status).toBe(200);
    const aminaVerifyJson = (await aminaVerifyRes.json()) as {
      data: { verificationStatus: string };
    };
    expect(aminaVerifyJson.data.verificationStatus).toBe("VERIFIED");

    // Verifying a MOTHER_REPORTED entry fails (400)
    const verifyMotherEntryRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${motherAncEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: motherAncEntryId }) },
    );
    expect(verifyMotherEntryRes.status).toBe(400);

    // Clinic 2 verifier (nurse.grace) cannot verify Clinic 1's entry even with an active grant (403)
    const rel2Res = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherToken, {
        clinicId: clinic2Id,
      }),
    );
    expect(rel2Res.status).toBe(201);
    const rel2Json = (await rel2Res.json()) as {
      data: { relationship: { id: string } };
    };
    const relationship2Id = rel2Json.data.relationship.id;

    const approve2Res = await decideRelationshipPost(
      authRequest(
        `/api/clinic/relationships/${relationship2Id}/decision`,
        "POST",
        adminKisumuToken,
        { decision: "APPROVED" },
      ),
      { params: Promise.resolve({ id: relationship2Id }) },
    );
    expect(approve2Res.status).toBe(200);

    const grantPreg2Res = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId: relationship2Id,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(grantPreg2Res.status).toBe(201);

    // Create a second unverified Clinic 1 entry so Clinic 2 verifier hits cross-clinic 403 (not already-verified 409)
    const clinicAnc2Res = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "ANC_CONTACT",
        pregnancyId,
        contactNumber: 2,
        contactDate: todayIso,
      }),
    );
    expect(clinicAnc2Res.status).toBe(201);
    const clinicAnc2Json = (await clinicAnc2Res.json()) as {
      data: { entryId: string };
    };

    const crossClinicVerifyRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${clinicAnc2Json.data.entryId}/verify`,
        "POST",
        nurseGraceToken,
        {},
      ),
      { params: Promise.resolve({ entryId: clinicAnc2Json.data.entryId }) },
    );
    expect(crossClinicVerifyRes.status).toBe(403);

    // 8. Mother submits correction request on verified Clinic 1 ANC entry; mother-reported target fails (400)
    const motherReqOnOwnRes = await createCorrectionRequestPost(
      authRequest("/api/correction-requests", "POST", motherToken, {
        targetEntryId: motherAncEntryId,
        note: "Should fail on own entry",
      }),
    );
    expect(motherReqOnOwnRes.status).toBe(400);

    const corrReqRes = await createCorrectionRequestPost(
      authRequest("/api/correction-requests", "POST", motherToken, {
        targetEntryId: clinicAncEntryId,
        note: "BP systolic was 130, not 160 on my clinic card.",
      }),
    );
    expect(corrReqRes.status).toBe(201);
    const corrReqJson = (await corrReqRes.json()) as {
      data: { correctionRequest: { id: string; status: CorrectionRequestState } };
    };
    const correctionRequestId = corrReqJson.data.correctionRequest.id;
    expect(corrReqJson.data.correctionRequest.status).toBe(
      CorrectionRequestState.OPEN,
    );

    // Duplicate open correction request on the same entry fails with 409
    const dupCorrReqRes = await createCorrectionRequestPost(
      authRequest("/api/correction-requests", "POST", motherToken, {
        targetEntryId: clinicAncEntryId,
        note: "Second pending request on the same entry",
      }),
    );
    expect(dupCorrReqRes.status).toBe(409);
    const dupCorrReqJson = (await dupCorrReqRes.json()) as {
      error: { code: string };
    };
    expect(dupCorrReqJson.error.code).toBe("DUPLICATE_CORRECTION_REQUEST");

    const clinicInboxRes = await listClinicCorrectionRequestsGet(
      authRequest(
        "/api/clinic/correction-requests",
        "GET",
        clinicianDavidToken,
      ),
    );
    expect(clinicInboxRes.status).toBe(200);
    const clinicInboxJson = (await clinicInboxRes.json()) as {
      data: { requests: Array<{ id: string }> };
    };
    expect(
      clinicInboxJson.data.requests.some((r) => r.id === correctionRequestId),
    ).toBe(true);

    // 9. clinician.david applies linked correction resolving the request:
    //    original stays intact, new entry is UNVERIFIED, second correction on original fails (409)
    const correctRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${clinicAncEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected systolic BP per mother clinic card",
          correctionRequestId,
          payload: {
            contactNumber: 1,
            contactDate: threeDaysAgoIso,
            recordedGestation: "17 weeks",
            weightKg: 64.5,
            bpSystolic: 130,
            bpDiastolic: 85,
          },
        },
      ),
      { params: Promise.resolve({ entryId: clinicAncEntryId }) },
    );
    expect(correctRes.status).toBe(201);
    const correctJson = (await correctRes.json()) as {
      data: {
        entryId: string;
        predecessorEntryId: string;
        verificationStatus: string;
      };
    };
    expect(correctJson.data.predecessorEntryId).toBe(clinicAncEntryId);
    expect(correctJson.data.verificationStatus).toBe("UNVERIFIED");

    const updatedReqRow = await prisma.correctionRequest.findUnique({
      where: { id: correctionRequestId },
    });
    expect(updatedReqRow?.status).toBe(CorrectionRequestState.CORRECTED);
    expect(updatedReqRow?.linkedCorrectionEntryId).toBe(
      correctJson.data.entryId,
    );

    const oldAncRow = await prisma.ancContact.findUnique({
      where: { entryId: clinicAncEntryId },
    });
    expect(oldAncRow?.isCurrent).toBe(false);
    expect(oldAncRow?.bpSystolic).toBe(160);

    const secondCorrectOnOriginalRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${clinicAncEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Trying to branch from superseded entry",
          payload: {
            contactNumber: 1,
            contactDate: threeDaysAgoIso,
          },
        },
      ),
      { params: Promise.resolve({ entryId: clinicAncEntryId }) },
    );
    expect(secondCorrectOnOriginalRes.status).toBe(409);

    // Requesting a correction on a superseded clinic entry also fails with 409
    const corrReqOnSupersededRes = await createCorrectionRequestPost(
      authRequest("/api/correction-requests", "POST", motherToken, {
        targetEntryId: clinicAncEntryId,
        note: "Requesting correction against already superseded version",
      }),
    );
    expect(corrReqOnSupersededRes.status).toBe(409);
    const corrReqOnSupersededJson = (await corrReqOnSupersededRes.json()) as {
      error: { code: string };
    };
    expect(corrReqOnSupersededJson.error.code).toBe("ALREADY_CORRECTED");

    // 10. Child-only grant boundary (AC-21): zero birthReports or reminderPreferences returned
    const childRes = await createChildPost(
      authRequest("/api/children", "POST", motherToken, {
        fullName: "Baraka Child",
        sex: "MALE",
        dateOfBirth: childDobIso,
      }),
    );
    expect(childRes.status).toBe(201);
    const childJson = (await childRes.json()) as {
      data: { childProfile: { id: string } };
    };
    const childId = childJson.data.childProfile.id;

    const grantChildRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId: relationship1Id,
        targetType: "CHILD",
        targetId: childId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(grantChildRes.status).toBe(201);

    const clinicChildRes = await getClinicChildGet(
      authRequest(
        `/api/clinic/children/${childId}`,
        "GET",
        clinicianDavidToken,
      ),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(clinicChildRes.status).toBe(200);
    const clinicChildJson = (await clinicChildRes.json()) as {
      data: Record<string, unknown>;
    };
    expect("birthReports" in clinicChildJson.data).toBe(false);
    expect("birthEvent" in clinicChildJson.data).toBe(false);
    expect("reminderPreferences" in clinicChildJson.data).toBe(false);
    const serializedStr = JSON.stringify(clinicChildJson.data);
    expect(serializedStr).not.toContain("birthReports");
    expect(serializedStr).not.toContain("reminderPreferences");
  }, 180_000);

  it("supports MOH216 booking profile, expanded ANC, investigations, O-POCUS, and preventive interventions", async () => {
    const todayIso = todayInNairobi();
    const lmpIso = addDaysToIsoDate(todayIso, -120);
    const threeDaysAgoIso = addDaysToIsoDate(todayIso, -3);
    const nextIfasDueIso = addDaysToIsoDate(todayIso, 56);

    let pregnancyId = grantedPregnancyId;
    if (!pregnancyId) {
      const pregRes = await createPregnancyPost(
        authRequest("/api/pregnancies", "POST", motherToken, { lmpDate: lmpIso }),
      );
      expect(pregRes.status).toBe(201);
      const pregJson = (await pregRes.json()) as {
        data: { pregnancy: { id: string } };
      };
      pregnancyId = pregJson.data.pregnancy.id;

      const relRes = await createRelationshipPost(
        authRequest("/api/relationships", "POST", motherToken, {
          clinicId: clinic1Id,
        }),
      );
      expect(relRes.status).toBe(201);
      const relJson = (await relRes.json()) as {
        data: { relationship: { id: string } };
      };

      const approveRes = await decideRelationshipPost(
        authRequest(
          `/api/clinic/relationships/${relJson.data.relationship.id}/decision`,
          "POST",
          adminKiberaToken,
          { decision: "APPROVED" },
        ),
        { params: Promise.resolve({ id: relJson.data.relationship.id }) },
      );
      expect(approveRes.status).toBe(200);

      const grantRes = await createGrantPost(
        authRequest("/api/grants", "POST", motherToken, {
          relationshipId: relJson.data.relationship.id,
          targetType: "PREGNANCY",
          targetId: pregnancyId,
          sharingNoticeAcknowledged: true,
          sharingNoticeVersion: SHARING_NOTICE_VERSION,
        }),
      );
      expect(grantRes.status).toBe(201);
    }

    // 1. MOH216 Phase 1: MATERNAL_BOOKING_PROFILE create (server-computed BMI & PHQ-2),
    //    verify, and linked-correct with atomic supersession (single isCurrent: true row)
    const createBookingRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "MATERNAL_BOOKING_PROFILE",
        pregnancyId,
        bookingDate: threeDaysAgoIso,
        ancNumber: "ANC-2026-101",
        pncNumber: "PNC-2026-101",
        groupAnc: true,
        bookingHeightCm: 165,
        bookingWeightKg: 68,
        county: "Nairobi",
        subCounty: "Kibra",
        hasHypertension: false,
        previousPregnancies: [
          {
            order: 1,
            year: 2022,
            ancVisits: 6,
            placeOfBirth: "Kibera Community Health Centre",
            gestationWeeks: 39,
            modeOfBirth: "Vaginal delivery",
            birthWeightGrams: 3250,
            sex: "FEMALE",
            outcome: "Live birth",
          },
        ],
        bookingBpSystolic: 118,
        bookingBpDiastolic: 74,
        bookingPulseBpm: 78,
        phq2Q1: 2,
        phq2Q2: 1,
        phq2Action: "Referred to facility psychologist",
      }),
    );
    expect(createBookingRes.status).toBe(201);
    const createBookingJson = (await createBookingRes.json()) as {
      data: {
        entryId: string;
        verificationStatus: string;
        maternalBookingProfile: {
          bookingBmi: number | null;
          phq2Score: number | null;
          isCurrent: boolean;
        };
      };
    };
    const bookingEntryId = createBookingJson.data.entryId;
    expect(createBookingJson.data.verificationStatus).toBe("UNVERIFIED");
    expect(createBookingJson.data.maternalBookingProfile.bookingBmi).toBe(25);
    expect(createBookingJson.data.maternalBookingProfile.phq2Score).toBe(3);
    expect(createBookingJson.data.maternalBookingProfile.isCurrent).toBe(true);

    const verifyBookingRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${bookingEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: bookingEntryId }) },
    );
    expect(verifyBookingRes.status).toBe(200);

    const correctBookingRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${bookingEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected booking weight after scale recalibration",
          payload: {
            bookingDate: threeDaysAgoIso,
            ancNumber: "ANC-2026-101",
            bookingHeightCm: 165,
            bookingWeightKg: 70,
            county: "Nairobi",
            phq2Q1: 2,
            phq2Q2: 2,
            phq2Action: "Psychologist appointment booked",
          },
        },
      ),
      { params: Promise.resolve({ entryId: bookingEntryId }) },
    );
    expect(correctBookingRes.status).toBe(201);
    const correctBookingJson = (await correctBookingRes.json()) as {
      data: {
        entryId: string;
        predecessorEntryId: string;
        verificationStatus: string;
      };
    };
    expect(correctBookingJson.data.predecessorEntryId).toBe(bookingEntryId);
    expect(correctBookingJson.data.verificationStatus).toBe("UNVERIFIED");

    const allBookingRows = await prisma.maternalBookingProfile.findMany({
      where: { pregnancyId },
    });
    expect(allBookingRows).toHaveLength(2);
    const currentBookingRows = allBookingRows.filter((row) => row.isCurrent);
    expect(currentBookingRows).toHaveLength(1);
    expect(currentBookingRows[0]?.entryId).toBe(
      correctBookingJson.data.entryId,
    );
    expect(Number(currentBookingRows[0]?.bookingBmi)).toBe(25.7);
    expect(currentBookingRows[0]?.phq2Score).toBe(4);

    // 2. MOH216 Phase 1: Expanded clinic ANC_CONTACT (contactNumber 9, urinalysis, pallor,
    //    O-POCUS, PHQ-2 q1:2 + q2:2 => 4, structured danger signs, clinical notes) + correction
    const clinicAnc9Res = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "ANC_CONTACT",
        pregnancyId,
        contactNumber: 9,
        contactDate: todayIso,
        recordedGestation: "38 weeks",
        weightKg: 74.2,
        bpSystolic: 122,
        bpDiastolic: 78,
        urinalysisDone: true,
        urinalysisFindings: ["PROTEINS", "GLUCOSE"],
        pallorPresent: false,
        opocusDone: true,
        phq2Q1: 2,
        phq2Q2: 2,
        dangerSigns: {
          SEVERE_HEADACHE: "PRESENT",
          VAGINAL_BLEEDING: "ABSENT",
        },
        dangerSignsAction: "Urgent obstetric review initiated",
        clinicalNotes: "Term follow-up assessment completed",
        referralNotes: "Referred to county hospital maternity clinic",
      }),
    );
    expect(clinicAnc9Res.status).toBe(201);
    const clinicAnc9Json = (await clinicAnc9Res.json()) as {
      data: {
        entryId: string;
        ancContact: {
          contactNumber: number;
          urinalysisDone: boolean | null;
          urinalysisFindings: string[] | null;
          pallorPresent: boolean | null;
          opocusDone: boolean | null;
          phq2Score: number | null;
          dangerSigns: Record<string, string> | null;
          dangerSignsAction: string | null;
          clinicalNotes: string | null;
          referralNotes: string | null;
        };
      };
    };
    const anc9EntryId = clinicAnc9Json.data.entryId;
    expect(clinicAnc9Json.data.ancContact.contactNumber).toBe(9);
    expect(clinicAnc9Json.data.ancContact.urinalysisDone).toBe(true);
    expect(clinicAnc9Json.data.ancContact.urinalysisFindings).toEqual([
      "PROTEINS",
      "GLUCOSE",
    ]);
    expect(clinicAnc9Json.data.ancContact.pallorPresent).toBe(false);
    expect(clinicAnc9Json.data.ancContact.opocusDone).toBe(true);
    expect(clinicAnc9Json.data.ancContact.phq2Score).toBe(4);
    expect(clinicAnc9Json.data.ancContact.dangerSigns?.SEVERE_HEADACHE).toBe(
      "PRESENT",
    );
    expect(clinicAnc9Json.data.ancContact.dangerSigns?.VAGINAL_BLEEDING).toBe(
      "ABSENT",
    );
    expect(clinicAnc9Json.data.ancContact.dangerSigns?.FEVER).toBe(
      "NOT_ASSESSED",
    );
    expect(clinicAnc9Json.data.ancContact.clinicalNotes).toBe(
      "Term follow-up assessment completed",
    );

    const correctAnc9Res = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${anc9EntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Updated urinalysis and PHQ-2 after reassessment",
          payload: {
            contactNumber: 9,
            contactDate: todayIso,
            recordedGestation: "38 weeks",
            weightKg: 74.2,
            urinalysisDone: true,
            urinalysisFindings: ["NORMAL"],
            pallorPresent: false,
            opocusDone: true,
            phq2Q1: 1,
            phq2Q2: 1,
            dangerSigns: {
              SEVERE_HEADACHE: "ABSENT",
              VAGINAL_BLEEDING: "ABSENT",
            },
            clinicalNotes: "Symptoms resolved on reassessment",
          },
        },
      ),
      { params: Promise.resolve({ entryId: anc9EntryId }) },
    );
    expect(correctAnc9Res.status).toBe(201);
    const correctAnc9Json = (await correctAnc9Res.json()) as {
      data: { entryId: string; predecessorEntryId: string };
    };
    expect(correctAnc9Json.data.predecessorEntryId).toBe(anc9EntryId);

    const oldAnc9Row = await prisma.ancContact.findUnique({
      where: { entryId: anc9EntryId },
    });
    const newAnc9Row = await prisma.ancContact.findUnique({
      where: { entryId: correctAnc9Json.data.entryId },
    });
    expect(oldAnc9Row?.isCurrent).toBe(false);
    expect(newAnc9Row?.isCurrent).toBe(true);
    expect(newAnc9Row?.phq2Score).toBe(2);
    expect(newAnc9Row?.clinicalNotes).toBe("Symptoms resolved on reassessment");

    // 3. MOH216 Phase 2: ANTENATAL_INVESTIGATION (Blood Group + OGTT create, verify, linked-correct)
    const bloodGroupRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "ANTENATAL_INVESTIGATION",
        pregnancyId,
        investigationType: "BLOOD_GROUP",
        datePerformed: threeDaysAgoIso,
        resultValue: "O Positive",
        resultStatus: "NORMAL",
        facilityOrLab: "Kibera CHC Lab",
        contactNumber: 1,
      }),
    );
    expect(bloodGroupRes.status).toBe(201);

    const ogttRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "ANTENATAL_INVESTIGATION",
        pregnancyId,
        investigationType: "OGTT_24_28",
        datePerformed: todayIso,
        resultValue: "8.4",
        resultUnit: "mmol/L",
        resultStatus: "ABNORMAL",
        facilityOrLab: "Kibera CHC Lab",
        contactNumber: 3,
        followUpAction: "Nutrition counselling and repeat glucose review",
      }),
    );
    expect(ogttRes.status).toBe(201);
    const ogttJson = (await ogttRes.json()) as {
      data: {
        entryId: string;
        verificationStatus: string;
        antenatalInvestigation: {
          investigationType: string;
          resultStatus: string;
        };
      };
    };
    const ogttEntryId = ogttJson.data.entryId;
    expect(ogttJson.data.verificationStatus).toBe("UNVERIFIED");
    expect(ogttJson.data.antenatalInvestigation.investigationType).toBe(
      "OGTT_24_28",
    );

    const verifyOgttRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ogttEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: ogttEntryId }) },
    );
    expect(verifyOgttRes.status).toBe(200);

    const correctOgttRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ogttEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected transcription from laboratory slip",
          payload: {
            investigationType: "OGTT_24_28",
            datePerformed: todayIso,
            resultValue: "7.2",
            resultUnit: "mmol/L",
            resultStatus: "NORMAL",
            facilityOrLab: "Kibera CHC Lab",
            contactNumber: 3,
          },
        },
      ),
      { params: Promise.resolve({ entryId: ogttEntryId }) },
    );
    expect(correctOgttRes.status).toBe(201);
    const correctOgttJson = (await correctOgttRes.json()) as {
      data: {
        entryId: string;
        predecessorEntryId: string;
        verificationStatus: string;
      };
    };
    expect(correctOgttJson.data.predecessorEntryId).toBe(ogttEntryId);
    expect(correctOgttJson.data.verificationStatus).toBe("UNVERIFIED");

    const oldOgttRow = await prisma.antenatalInvestigation.findUnique({
      where: { entryId: ogttEntryId },
    });
    const newOgttRow = await prisma.antenatalInvestigation.findUnique({
      where: { entryId: correctOgttJson.data.entryId },
    });
    expect(oldOgttRow?.isCurrent).toBe(false);
    expect(newOgttRow?.isCurrent).toBe(true);
    expect(newOgttRow?.resultValue).toBe("7.2");

    // 4. MOH216 Phase 2: OPOCUS_FINDING (2nd trimester abnormal finding + referral, verify, correct)
    const opocusRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "OPOCUS_FINDING",
        pregnancyId,
        trimester: 2,
        examDate: todayIso,
        contactNumber: 4,
        singleFetusNormal: true,
        fetusCount: 1,
        placentaFundalNormal: false,
        placentaLocation: "Low-lying anterior",
        presentationCephalicNormal: true,
        fetalPresentation: "Cephalic",
        lieLongitudinalNormal: true,
        fetalLie: "Longitudinal",
        sdvpNormal: true,
        sdvpCm: 4.8,
        fhrNormal: true,
        fhrBpm: 146,
        biometricsCorrelateNormal: true,
        followUpCare: "DIAGNOSTIC_ULTRASOUND",
        notes: "Referred for formal diagnostic obstetric ultrasound",
      }),
    );
    expect(opocusRes.status).toBe(201);
    const opocusJson = (await opocusRes.json()) as {
      data: {
        entryId: string;
        opocusFinding: {
          trimester: number;
          placentaFundalNormal: boolean | null;
          followUpCare: string;
        };
      };
    };
    const opocusEntryId = opocusJson.data.entryId;
    expect(opocusJson.data.opocusFinding.trimester).toBe(2);
    expect(opocusJson.data.opocusFinding.placentaFundalNormal).toBe(false);
    expect(opocusJson.data.opocusFinding.followUpCare).toBe(
      "DIAGNOSTIC_ULTRASOUND",
    );

    const verifyOpocusRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${opocusEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: opocusEntryId }) },
    );
    expect(verifyOpocusRes.status).toBe(200);

    const correctOpocusRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${opocusEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Added updated referral facility note",
          payload: {
            trimester: 2,
            examDate: todayIso,
            contactNumber: 4,
            singleFetusNormal: true,
            fetusCount: 1,
            placentaFundalNormal: false,
            placentaLocation: "Low-lying anterior — formal scan booked",
            sdvpNormal: true,
            sdvpCm: 4.8,
            fhrNormal: true,
            fhrBpm: 146,
            biometricsCorrelateNormal: true,
            followUpCare: "DIAGNOSTIC_ULTRASOUND",
            notes: "Booked at County Referral Hospital imaging unit",
          },
        },
      ),
      { params: Promise.resolve({ entryId: opocusEntryId }) },
    );
    expect(correctOpocusRes.status).toBe(201);
    const correctOpocusJson = (await correctOpocusRes.json()) as {
      data: { entryId: string; predecessorEntryId: string };
    };
    expect(correctOpocusJson.data.predecessorEntryId).toBe(opocusEntryId);

    const oldOpocusRow = await prisma.opocusFinding.findUnique({
      where: { entryId: opocusEntryId },
    });
    const newOpocusRow = await prisma.opocusFinding.findUnique({
      where: { entryId: correctOpocusJson.data.entryId },
    });
    expect(oldOpocusRow?.isCurrent).toBe(false);
    expect(newOpocusRow?.isCurrent).toBe(true);

    // 5. MOH216 Phase 2: PREVENTIVE_INTERVENTION (IFAS 56 tablets at 12 weeks, verify, correct)
    const ifasRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "PREVENTIVE_INTERVENTION",
        pregnancyId,
        category: "IFAS",
        itemName: "IFAS (60mg Iron + 400mcg Folic Acid)",
        doseNumber: 1,
        contactNumber: 1,
        gestationWeeks: 12,
        quantityDispensed: 56,
        dosageInstructions: "1 tablet once daily with meals",
        dateGiven: threeDaysAgoIso,
        nextDueDate: nextIfasDueIso,
        continued: true,
        adherenceNotes: "Counselled on daily adherence",
      }),
    );
    expect(ifasRes.status).toBe(201);
    const ifasJson = (await ifasRes.json()) as {
      data: {
        entryId: string;
        preventiveIntervention: {
          category: string;
          quantityDispensed: number | null;
          gestationWeeks: number | null;
        };
      };
    };
    const ifasEntryId = ifasJson.data.entryId;
    expect(ifasJson.data.preventiveIntervention.category).toBe("IFAS");
    expect(ifasJson.data.preventiveIntervention.quantityDispensed).toBe(56);
    expect(ifasJson.data.preventiveIntervention.gestationWeeks).toBe(12);

    const verifyIfasRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ifasEntryId}/verify`,
        "POST",
        nurseAminaToken,
        {},
      ),
      { params: Promise.resolve({ entryId: ifasEntryId }) },
    );
    expect(verifyIfasRes.status).toBe(200);

    const correctIfasRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ifasEntryId}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected tablet count issued from pharmacy register",
          payload: {
            category: "IFAS",
            itemName: "IFAS (60mg Iron + 400mcg Folic Acid)",
            doseNumber: 1,
            contactNumber: 1,
            gestationWeeks: 12,
            quantityDispensed: 60,
            dosageInstructions: "1 tablet once daily with meals",
            dateGiven: threeDaysAgoIso,
            nextDueDate: nextIfasDueIso,
            continued: true,
            adherenceNotes: "60 tablets dispensed per pharmacy register",
          },
        },
      ),
      { params: Promise.resolve({ entryId: ifasEntryId }) },
    );
    expect(correctIfasRes.status).toBe(201);
    const correctIfasJson = (await correctIfasRes.json()) as {
      data: { entryId: string; predecessorEntryId: string };
    };
    expect(correctIfasJson.data.predecessorEntryId).toBe(ifasEntryId);

    const oldIfasRow = await prisma.preventiveIntervention.findUnique({
      where: { entryId: ifasEntryId },
    });
    const newIfasRow = await prisma.preventiveIntervention.findUnique({
      where: { entryId: correctIfasJson.data.entryId },
    });
    expect(oldIfasRow?.isCurrent).toBe(false);
    expect(newIfasRow?.isCurrent).toBe(true);
    expect(newIfasRow?.quantityDispensed).toBe(60);

    // 6. Verify GET /api/clinic/pregnancies/[id] returns all Phase 1 + Phase 2 arrays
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
        maternalBookingProfiles: Array<{ entryId: string }>;
        ancContacts: Array<{
          entryId: string;
          contactNumber: number;
          phq2Score: number | null;
        }>;
        antenatalInvestigations: Array<{
          entryId: string;
          isCurrent: boolean;
        }>;
        opocusFindings: Array<{ entryId: string; isCurrent: boolean }>;
        preventiveInterventions: Array<{
          entryId: string;
          isCurrent: boolean;
          quantityDispensed: number | null;
        }>;
      };
    };
    expect(clinicPregJson.data.maternalBookingProfiles).toHaveLength(2);
    expect(
      clinicPregJson.data.ancContacts.some(
        (c) =>
          c.entryId === correctAnc9Json.data.entryId &&
          c.contactNumber === 9 &&
          c.phq2Score === 2,
      ),
    ).toBe(true);
    expect(clinicPregJson.data.antenatalInvestigations).toHaveLength(3);
    expect(clinicPregJson.data.opocusFindings).toHaveLength(2);
    expect(clinicPregJson.data.preventiveInterventions).toHaveLength(2);
    expect(
      clinicPregJson.data.preventiveInterventions.some(
        (p) =>
          p.entryId === correctIfasJson.data.entryId &&
          p.isCurrent &&
          p.quantityDispensed === 60,
      ),
    ).toBe(true);
  }, 180_000);
});
