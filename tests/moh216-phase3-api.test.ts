import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getMotherChildEidGet } from "@/app/api/children/[id]/eid/route";
import { GET as getMotherChildGet } from "@/app/api/children/[id]/route";
import { POST as createChildPost } from "@/app/api/children/route";
import { GET as getClinicChildGet } from "@/app/api/clinic/children/[id]/route";
import { GET as getClinicChildSensitiveGet } from "@/app/api/clinic/children/[id]/sensitive/route";
import { POST as correctClinicEntryPost } from "@/app/api/clinic/entries/[entryId]/correct/route";
import { POST as verifyClinicEntryPost } from "@/app/api/clinic/entries/[entryId]/verify/route";
import { POST as createClinicEntryPost } from "@/app/api/clinic/entries/route";
import { GET as getClinicPregnancyGet } from "@/app/api/clinic/pregnancies/[id]/route";
import { GET as getClinicPregnancySensitiveGet } from "@/app/api/clinic/pregnancies/[id]/sensitive/route";
import { POST as decideRelationshipPost } from "@/app/api/clinic/relationships/[id]/decision/route";
import { POST as createCorrectionRequestPost } from "@/app/api/correction-requests/route";
import { POST as revokeGrantPost } from "@/app/api/grants/[id]/revoke/route";
import { POST as createGrantPost } from "@/app/api/grants/route";
import { GET as getMotherPregnancyGet } from "@/app/api/pregnancies/[id]/route";
import { GET as getMotherPregnancySerologyGet } from "@/app/api/pregnancies/[id]/serology/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as createRelationshipPost } from "@/app/api/relationships/route";
import { AuditOutcome, UserRole } from "@/generated/prisma/client";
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

describe("MOH216 Phase 3 APIs: serology/HIV, confidential IPV, delivery, postnatal care, and strict privacy isolation", () => {
  const testMotherEmail = `test.phase3.${randomUUID()}@momhaven.test`;
  let motherUserId = "";
  let motherId = "";
  let motherToken = "";

  let clinic1Id = "";
  let adminKiberaToken = "";
  let nurseAminaToken = "";
  let clinicianDavidToken = "";

  const createdSessionHashes: string[] = [];

  async function issueTrackedSession(userId: string): Promise<string> {
    const session = await createSession(userId);
    createdSessionHashes.push(hashToken(session.rawToken));
    return session.rawToken;
  }

  beforeAll(async () => {
    const clinic1 = await prisma.clinicFacility.findFirst({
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
    });

    const nurseAmina = clinic1?.staffIdentities.find(
      (s) => s.fullName === "Amina Ochieng",
    );
    const clinicianDavid = clinic1?.staffIdentities.find(
      (s) => s.fullName === "David Kamau",
    );

    if (!clinic1 || !nurseAmina || !clinicianDavid) {
      throw new Error(
        "Seeded Kibera clinic and staff must exist before running moh216-phase3-api.test.ts",
      );
    }

    clinic1Id = clinic1.id;

    const passwordHash = await hashPassword("Phase3Test2026!");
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
        fullName: "Atieno Phase3 Test Mother",
        dateOfBirth: new Date("1995-08-14T00:00:00.000Z"),
        phone: "+254700000321",
      },
    });
    motherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    [motherToken, adminKiberaToken, nurseAminaToken, clinicianDavidToken] =
      await Promise.all([
        issueTrackedSession(motherUser.id),
        issueTrackedSession(clinic1.accountHolderUserId),
        issueTrackedSession(nurseAmina.userId),
        issueTrackedSession(clinicianDavid.userId),
      ]);
  }, 30_000);

  afterAll(async () => {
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

  it("supports create, verify, linked-correct for all 6 Phase 3 types and enforces strict confidentiality isolation & audited access", async () => {
    const todayIso = todayInNairobi();
    const lmpIso = addDaysToIsoDate(todayIso, -260);
    const fiveDaysAgoIso = addDaysToIsoDate(todayIso, -5);
    const threeDaysAgoIso = addDaysToIsoDate(todayIso, -3);
    const twoDaysAgoIso = addDaysToIsoDate(todayIso, -2);
    const childDobIso = addDaysToIsoDate(todayIso, -30);

    // 1. Create active pregnancy + active child + approved relationship + grants
    const pregRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", motherToken, { lmpDate: lmpIso }),
    );
    expect(pregRes.status).toBe(201);
    const pregJson = (await pregRes.json()) as {
      data: { pregnancy: { id: string } };
    };
    const pregnancyId = pregJson.data.pregnancy.id;

    const childRes = await createChildPost(
      authRequest("/api/children", "POST", motherToken, {
        fullName: "Baby Phase3",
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

    const pregGrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(pregGrantRes.status).toBe(201);
    const pregGrantJson = (await pregGrantRes.json()) as {
      data: { grant: { id: string } };
    };
    const pregnancyGrantId = pregGrantJson.data.grant.id;

    const childGrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId,
        targetType: "CHILD",
        targetId: childId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(childGrantRes.status).toBe(201);
    const childGrantJson = (await childGrantRes.json()) as {
      data: { grant: { id: string } };
    };
    const childGrantId = childGrantJson.data.grant.id;

    // Snapshot mother notification count before creating sensitive entries
    const notifCountBeforeSensitive = await prisma.inAppNotification.count({
      where: { userId: motherUserId },
    });

    // 2. Create SEROLOGY_FOLLOWUP -> linked correction -> verify successor -> reject verify on superseded (409)
    const serologyMarker = "TDF-3TC-DTG-SECRET-MARKER";
    const serologyRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "SEROLOGY_FOLLOWUP",
        pregnancyId,
        timepoint: "THIRD_TRIMESTER",
        testDate: fiveDaysAgoIso,
        hivResult: "REACTIVE",
        syphilisResult: "NON_REACTIVE",
        hepatitisBResult: "NON_REACTIVE",
        prepEligibilityAssessed: false,
        artRegimen: serologyMarker,
        viralLoadStage: "PRETREATMENT_OR_BASELINE",
        viralLoadDate: fiveDaysAgoIso,
        viralLoadResult: "LDL",
        infantFeedingCounselled: true,
        exclusiveBfCounselled: true,
        earlyInitiationCounselled: true,
      }),
    );
    expect(serologyRes.status).toBe(201);
    const serologyJson = (await serologyRes.json()) as {
      data: { entryId: string };
    };
    const serologyEntry1Id = serologyJson.data.entryId;

    const serologyCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${serologyEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Updated viral load result value",
          payload: {
            timepoint: "THIRD_TRIMESTER",
            testDate: fiveDaysAgoIso,
            hivResult: "REACTIVE",
            syphilisResult: "NON_REACTIVE",
            hepatitisBResult: "NON_REACTIVE",
            artRegimen: serologyMarker,
            viralLoadStage: "PRETREATMENT_OR_BASELINE",
            viralLoadDate: fiveDaysAgoIso,
            viralLoadResult: "<20 copies/mL",
          },
        },
      ),
      { params: Promise.resolve({ entryId: serologyEntry1Id }) },
    );
    expect(serologyCorrRes.status).toBe(201);
    const serologyCorrJson = (await serologyCorrRes.json()) as {
      data: { entryId: string };
    };
    const serologyEntry2Id = serologyCorrJson.data.entryId;

    // Verifying superseded entry must return 409 ALREADY_SUPERSEDED
    const verifySupersededRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${serologyEntry1Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: serologyEntry1Id }) },
    );
    expect(verifySupersededRes.status).toBe(409);

    // Verifying current successor entry returns 200
    const verifySerologyRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${serologyEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: serologyEntry2Id }) },
    );
    expect(verifySerologyRes.status).toBe(200);

    // 3. Create CONFIDENTIAL_IPV_ASSESSMENT -> linked correction -> verify
    const ipvSecretNote = "IPV-SAFEGUARDING-STRICTLY-CLINICIAN-ONLY-9941";
    const ipvRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "CONFIDENTIAL_IPV_ASSESSMENT",
        pregnancyId,
        encounterContext: "ANC",
        contactNumber: 4,
        assessmentDate: fiveDaysAgoIso,
        screeningDone: true,
        disclosureStatus: "DISCLOSED",
        safetyPlanDiscussed: true,
        referralOffered: true,
        referralDetails: "GBV recovery centre referral",
        clinicianNotes: ipvSecretNote,
      }),
    );
    expect(ipvRes.status).toBe(201);
    const ipvJson = (await ipvRes.json()) as { data: { entryId: string } };
    const ipvEntry1Id = ipvJson.data.entryId;

    const ipvCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ipvEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Clarified safety plan follow-up",
          payload: {
            encounterContext: "ANC",
            contactNumber: 4,
            assessmentDate: fiveDaysAgoIso,
            screeningDone: true,
            disclosureStatus: "DISCLOSED",
            safetyPlanDiscussed: true,
            referralOffered: true,
            referralDetails: "GBV recovery centre referral — accepted",
            clinicianNotes: ipvSecretNote,
          },
        },
      ),
      { params: Promise.resolve({ entryId: ipvEntry1Id }) },
    );
    expect(ipvCorrRes.status).toBe(201);
    const ipvCorrJson = (await ipvCorrRes.json()) as {
      data: { entryId: string };
    };
    const ipvEntry2Id = ipvCorrJson.data.entryId;

    const verifyIpvRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${ipvEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: ipvEntry2Id }) },
    );
    expect(verifyIpvRes.status).toBe(200);

    // 4. Create EXPOSED_INFANT_EID -> linked correction -> verify
    const eidSecretMarker = "AZT-NVP-EID-SECRET-MARKER";
    const eidRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "EXPOSED_INFANT_EID",
        childId,
        testMilestone: "BIRTH_DNA_PCR_1",
        sampleDate: threeDaysAgoIso,
        result: "PENDING",
        riskCategory: "HIGH_RISK",
        arvProphylaxisRegimen: eidSecretMarker,
        ctxProphylaxisStarted: false,
        hepBBirthDoseGiven: true,
        hepBImmunoglobulinGiven: false,
      }),
    );
    expect(eidRes.status).toBe(201);
    const eidJson = (await eidRes.json()) as { data: { entryId: string } };
    const eidEntry1Id = eidJson.data.entryId;

    const eidCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${eidEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "PCR result returned from lab",
          payload: {
            testMilestone: "BIRTH_DNA_PCR_1",
            sampleDate: threeDaysAgoIso,
            result: "NEGATIVE",
            riskCategory: "HIGH_RISK",
            arvProphylaxisRegimen: eidSecretMarker,
            ctxProphylaxisStarted: true,
            hepBBirthDoseGiven: true,
            hepBImmunoglobulinGiven: false,
          },
        },
      ),
      { params: Promise.resolve({ entryId: eidEntry1Id }) },
    );
    expect(eidCorrRes.status).toBe(201);
    const eidCorrJson = (await eidCorrRes.json()) as {
      data: { entryId: string };
    };
    const eidEntry2Id = eidCorrJson.data.entryId;

    const verifyEidRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${eidEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: eidEntry2Id }) },
    );
    expect(verifyEidRes.status).toBe(200);

    // Verify ZERO in_app_notifications were created by serology, IPV, or EID entries
    const notifCountAfterSensitive = await prisma.inAppNotification.count({
      where: { userId: motherUserId },
    });
    expect(notifCountAfterSensitive).toBe(notifCountBeforeSensitive);

    // 5. Create DELIVERY_RECORD -> linked correction -> verify
    const delRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "DELIVERY_RECORD",
        pregnancyId,
        deliveryDate: threeDaysAgoIso,
        deliveryTime: "14:30",
        gestationWeeks: 39,
        termStatus: "TERM_GTE37",
        placeOfChildbirth: "HEALTH_FACILITY",
        modeOfBirth: "SVD",
        bpSystolic: 118,
        bpDiastolic: 74,
        complications: ["PPH"],
        motherDrugsAdministered: ["OXYTOCIN_MISOPROSTOL"],
        conductedByCadre: "MIDWIFE",
        skinToSkinImmediate: true,
        breastfeedingWithin1Hr: true,
        apgar1Min: 8,
        apgar5Min: 9,
        apgar10Min: 10,
        resuscitationDone: false,
        babyDrugsAdministered: ["VIT_K", "TEO", "CHX_7_1"],
        birthLengthCm: 49.5,
        headCircumferenceCm: 34.0,
        delayedBathing24Hr: true,
      }),
    );
    expect(delRes.status).toBe(201);
    const delJson = (await delRes.json()) as { data: { entryId: string } };
    const delEntry1Id = delJson.data.entryId;

    const delCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${delEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected APGAR 1 min score from delivery register",
          payload: {
            deliveryDate: threeDaysAgoIso,
            deliveryTime: "14:30",
            gestationWeeks: 39,
            termStatus: "TERM_GTE37",
            placeOfChildbirth: "HEALTH_FACILITY",
            modeOfBirth: "SVD",
            apgar1Min: 9,
            apgar5Min: 10,
            apgar10Min: 10,
            conductedByCadre: "MIDWIFE",
            babyDrugsAdministered: ["VIT_K", "TEO", "CHX_7_1"],
          },
        },
      ),
      { params: Promise.resolve({ entryId: delEntry1Id }) },
    );
    expect(delCorrRes.status).toBe(201);
    const delCorrJson = (await delCorrRes.json()) as {
      data: { entryId: string };
    };
    const delEntry2Id = delCorrJson.data.entryId;

    const verifyDelRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${delEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: delEntry2Id }) },
    );
    expect(verifyDelRes.status).toBe(200);

    // 6. Create MATERNAL_POSTNATAL_VISIT (with PHQ-2 -> server computes phq2Score = 3) -> linked correction -> verify
    const matPncRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "MATERNAL_POSTNATAL_VISIT",
        pregnancyId,
        visitTiming: "WITHIN_48_HOURS",
        visitDate: twoDaysAgoIso,
        bpSystolic: 116,
        bpDiastolic: 72,
        temperatureC: 36.7,
        pulseBpm: 76,
        haemoglobinGdl: 11.4,
        fistulaScreened: true,
        fistulaResult: "NONE",
        fpCounselled: true,
        fpMethod: "LAM",
        cervicalCancerScreened: false,
        groupPncEnrolled: true,
        phq2Q1: 1,
        phq2Q2: 2,
      }),
    );
    expect(matPncRes.status).toBe(201);
    const matPncJson = (await matPncRes.json()) as {
      data: {
        entryId: string;
        maternalPostnatalVisit: { phq2Score: number | null };
      };
    };
    const matPncEntry1Id = matPncJson.data.entryId;
    expect(matPncJson.data.maternalPostnatalVisit.phq2Score).toBe(3);

    const matPncCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${matPncEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Updated PHQ-2 Q2 score",
          payload: {
            visitTiming: "WITHIN_48_HOURS",
            visitDate: twoDaysAgoIso,
            bpSystolic: 116,
            bpDiastolic: 72,
            phq2Q1: 2,
            phq2Q2: 2,
          },
        },
      ),
      { params: Promise.resolve({ entryId: matPncEntry1Id }) },
    );
    expect(matPncCorrRes.status).toBe(201);
    const matPncCorrJson = (await matPncCorrRes.json()) as {
      data: { entryId: string };
    };
    const matPncEntry2Id = matPncCorrJson.data.entryId;

    const verifyMatPncRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${matPncEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: matPncEntry2Id }) },
    );
    expect(verifyMatPncRes.status).toBe(200);

    // 7. Create CHILD_POSTNATAL_VISIT -> linked correction -> verify
    const childPncRes = await createClinicEntryPost(
      authRequest("/api/clinic/entries", "POST", clinicianDavidToken, {
        recordType: "CHILD_POSTNATAL_VISIT",
        childId,
        visitTiming: "WITHIN_48_HOURS",
        visitDate: twoDaysAgoIso,
        generalCondition: "WELL",
        temperatureC: 36.8,
        respiratoryRate: 44,
        oxygenSaturationPct: 98,
        wetDiapersPerDay: 6,
        exclusiveBreastfeeding: true,
        bfPositioningCorrect: true,
        bfAttachmentGood: true,
        umbilicalCordStatus: "CLEAN_DRY",
        immunizationStarted: true,
        pretermSupplements: ["IRON_DROPS", "VITAMIN_D"],
        sickleCellScreening: "NORMAL",
      }),
    );
    expect(childPncRes.status).toBe(201);
    const childPncJson = (await childPncRes.json()) as {
      data: { entryId: string };
    };
    const childPncEntry1Id = childPncJson.data.entryId;

    const childPncCorrRes = await correctClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${childPncEntry1Id}/correct`,
        "POST",
        clinicianDavidToken,
        {
          correctionReason: "Corrected wet diapers count",
          payload: {
            visitTiming: "WITHIN_48_HOURS",
            visitDate: twoDaysAgoIso,
            generalCondition: "WELL",
            temperatureC: 36.8,
            wetDiapersPerDay: 7,
            exclusiveBreastfeeding: true,
            umbilicalCordStatus: "CLEAN_DRY",
            pretermSupplements: ["IRON_DROPS", "VITAMIN_D"],
            sickleCellScreening: "NORMAL",
          },
        },
      ),
      { params: Promise.resolve({ entryId: childPncEntry1Id }) },
    );
    expect(childPncCorrRes.status).toBe(201);
    const childPncCorrJson = (await childPncCorrRes.json()) as {
      data: { entryId: string };
    };
    const childPncEntry2Id = childPncCorrJson.data.entryId;

    const verifyChildPncRes = await verifyClinicEntryPost(
      authRequest(
        `/api/clinic/entries/${childPncEntry2Id}/verify`,
        "POST",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ entryId: childPncEntry2Id }) },
    );
    expect(verifyChildPncRes.status).toBe(200);

    // 8. CRITICAL PRIVACY ISOLATION CHECKS on general pregnancy & child endpoints
    const clinicPregOverviewRes = await getClinicPregnancyGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}`,
        "GET",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(clinicPregOverviewRes.status).toBe(200);
    const clinicPregOverviewText = await clinicPregOverviewRes.text();
    const clinicPregOverview = JSON.parse(clinicPregOverviewText) as {
      data: Record<string, unknown> & {
        deliveryRecords: Array<{ entryId: string; isCurrent: boolean }>;
        maternalPostnatalVisits: Array<{
          entryId: string;
          isCurrent: boolean;
          phq2Score: number | null;
        }>;
      };
    };
    expect(clinicPregOverview.data).not.toHaveProperty("serologyFollowups");
    expect(clinicPregOverview.data).not.toHaveProperty(
      "confidentialIpvAssessments",
    );
    expect(clinicPregOverviewText).not.toContain(serologyMarker);
    expect(clinicPregOverviewText).not.toContain(ipvSecretNote);
    expect(clinicPregOverview.data.deliveryRecords.length).toBe(2);
    expect(
      clinicPregOverview.data.maternalPostnatalVisits.find(
        (v) => v.entryId === matPncEntry2Id,
      )?.phq2Score,
    ).toBe(4);

    const motherPregOverviewRes = await getMotherPregnancyGet(
      authRequest(`/api/pregnancies/${pregnancyId}`, "GET", motherToken),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(motherPregOverviewRes.status).toBe(200);
    const motherPregOverviewText = await motherPregOverviewRes.text();
    const motherPregOverview = JSON.parse(motherPregOverviewText) as {
      data: Record<string, unknown> & {
        deliveryRecords: Array<{ entryId: string }>;
        maternalPostnatalVisits: Array<{ entryId: string }>;
      };
    };
    expect(motherPregOverview.data).not.toHaveProperty("serologyFollowups");
    expect(motherPregOverview.data).not.toHaveProperty(
      "confidentialIpvAssessments",
    );
    expect(motherPregOverviewText).not.toContain(serologyMarker);
    expect(motherPregOverviewText).not.toContain(ipvSecretNote);
    expect(motherPregOverview.data.deliveryRecords.length).toBe(2);
    expect(motherPregOverview.data.maternalPostnatalVisits.length).toBe(2);

    const clinicChildOverviewRes = await getClinicChildGet(
      authRequest(`/api/clinic/children/${childId}`, "GET", nurseAminaToken),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(clinicChildOverviewRes.status).toBe(200);
    const clinicChildOverviewText = await clinicChildOverviewRes.text();
    const clinicChildOverview = JSON.parse(clinicChildOverviewText) as {
      data: Record<string, unknown> & {
        childPostnatalVisits: Array<{ entryId: string }>;
      };
    };
    expect(clinicChildOverview.data).not.toHaveProperty("exposedInfantEids");
    expect(clinicChildOverviewText).not.toContain(eidSecretMarker);
    expect(clinicChildOverview.data.childPostnatalVisits.length).toBe(2);

    const motherChildOverviewRes = await getMotherChildGet(
      authRequest(`/api/children/${childId}`, "GET", motherToken),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(motherChildOverviewRes.status).toBe(200);
    const motherChildOverviewText = await motherChildOverviewRes.text();
    const motherChildOverview = JSON.parse(motherChildOverviewText) as {
      data: Record<string, unknown> & {
        childPostnatalVisits: Array<{ entryId: string }>;
      };
    };
    expect(motherChildOverview.data).not.toHaveProperty("exposedInfantEids");
    expect(motherChildOverviewText).not.toContain(eidSecretMarker);
    expect(motherChildOverview.data.childPostnatalVisits.length).toBe(2);

    // 9. Mother opt-in serology & EID endpoints — serology NEVER leaks IPV
    const motherSerologyRes = await getMotherPregnancySerologyGet(
      authRequest(
        `/api/pregnancies/${pregnancyId}/serology`,
        "GET",
        motherToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(motherSerologyRes.status).toBe(200);
    const motherSerologyText = await motherSerologyRes.text();
    const motherSerology = JSON.parse(motherSerologyText) as {
      data: Record<string, unknown> & {
        serologyFollowups: Array<{ entryId: string; isCurrent: boolean }>;
      };
    };
    expect(motherSerology.data.serologyFollowups.length).toBe(2);
    expect(motherSerology.data).not.toHaveProperty(
      "confidentialIpvAssessments",
    );
    expect(motherSerologyText).not.toContain(ipvSecretNote);

    // Mother cannot probe or create a correction request against a clinician-only IPV entry (neutral 404)
    const ipvCorrReqRes = await createCorrectionRequestPost(
      authRequest("/api/correction-requests", "POST", motherToken, {
        targetEntryId: ipvEntry2Id,
        note: "Probing IPV entry",
      }),
    );
    expect(ipvCorrReqRes.status).toBe(404);

    const motherEidRes = await getMotherChildEidGet(
      authRequest(`/api/children/${childId}/eid`, "GET", motherToken),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(motherEidRes.status).toBe(200);
    const motherEid = (await motherEidRes.json()) as {
      data: { exposedInfantEids: Array<{ entryId: string }> };
    };
    expect(motherEid.data.exposedInfantEids.length).toBe(2);

    // 10. Restricted clinic endpoints: HEALTHCARE_WORKER succeeds & audits; CLINIC_ACCOUNT_HOLDER & MOTHER rejected (403)
    const adminPregSensitiveRes = await getClinicPregnancySensitiveGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}/sensitive`,
        "GET",
        adminKiberaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(adminPregSensitiveRes.status).toBe(403);

    const motherPregSensitiveRes = await getClinicPregnancySensitiveGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}/sensitive`,
        "GET",
        motherToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(motherPregSensitiveRes.status).toBe(403);

    const adminChildSensitiveRes = await getClinicChildSensitiveGet(
      authRequest(
        `/api/clinic/children/${childId}/sensitive`,
        "GET",
        adminKiberaToken,
      ),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(adminChildSensitiveRes.status).toBe(403);

    const hcwPregSensitiveRes = await getClinicPregnancySensitiveGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}/sensitive`,
        "GET",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(hcwPregSensitiveRes.status).toBe(200);
    const hcwPregSensitive = (await hcwPregSensitiveRes.json()) as {
      data: {
        serologyFollowups: Array<{ entryId: string }>;
        confidentialIpvAssessments: Array<{
          entryId: string;
          clinicianNotes: string | null;
        }>;
      };
    };
    expect(hcwPregSensitive.data.serologyFollowups.length).toBe(2);
    expect(hcwPregSensitive.data.confidentialIpvAssessments.length).toBe(2);
    expect(
      hcwPregSensitive.data.confidentialIpvAssessments.some(
        (v) => v.clinicianNotes === ipvSecretNote,
      ),
    ).toBe(true);

    const hcwChildSensitiveRes = await getClinicChildSensitiveGet(
      authRequest(
        `/api/clinic/children/${childId}/sensitive`,
        "GET",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(hcwChildSensitiveRes.status).toBe(200);
    const hcwChildSensitive = (await hcwChildSensitiveRes.json()) as {
      data: { exposedInfantEids: Array<{ entryId: string }> };
    };
    expect(hcwChildSensitive.data.exposedInfantEids.length).toBe(2);

    // Assert audit events were written for sensitive clinic views
    const [pregViewAudit, childViewAudit] = await Promise.all([
      prisma.auditEvent.findFirst({
        where: {
          clinicId: clinic1Id,
          actionType: "CLINIC_SENSITIVE_PREGNANCY_VIEWED",
          targetId: pregnancyId,
          outcome: AuditOutcome.SUCCESS,
        },
      }),
      prisma.auditEvent.findFirst({
        where: {
          clinicId: clinic1Id,
          actionType: "CLINIC_SENSITIVE_CHILD_VIEWED",
          targetId: childId,
          outcome: AuditOutcome.SUCCESS,
        },
      }),
    ]);
    expect(pregViewAudit).not.toBeNull();
    expect(childViewAudit).not.toBeNull();

    // 11. Revoke pregnancy & child grants -> restricted clinic endpoints must return 403 and log DENIED
    const revokePregRes = await revokeGrantPost(
      authRequest(`/api/grants/${pregnancyGrantId}/revoke`, "POST", motherToken),
      { params: Promise.resolve({ id: pregnancyGrantId }) },
    );
    expect(revokePregRes.status).toBe(200);

    const revokeChildRes = await revokeGrantPost(
      authRequest(`/api/grants/${childGrantId}/revoke`, "POST", motherToken),
      { params: Promise.resolve({ id: childGrantId }) },
    );
    expect(revokeChildRes.status).toBe(200);

    const revokedPregSensitiveRes = await getClinicPregnancySensitiveGet(
      authRequest(
        `/api/clinic/pregnancies/${pregnancyId}/sensitive`,
        "GET",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(revokedPregSensitiveRes.status).toBe(403);

    const revokedChildSensitiveRes = await getClinicChildSensitiveGet(
      authRequest(
        `/api/clinic/children/${childId}/sensitive`,
        "GET",
        nurseAminaToken,
      ),
      { params: Promise.resolve({ id: childId }) },
    );
    expect(revokedChildSensitiveRes.status).toBe(403);

    const [pregDeniedAudit, childDeniedAudit] = await Promise.all([
      prisma.auditEvent.findFirst({
        where: {
          clinicId: clinic1Id,
          actionType: "CLINIC_SENSITIVE_PREGNANCY_VIEWED",
          targetId: pregnancyId,
          outcome: AuditOutcome.DENIED,
        },
      }),
      prisma.auditEvent.findFirst({
        where: {
          clinicId: clinic1Id,
          actionType: "CLINIC_SENSITIVE_CHILD_VIEWED",
          targetId: childId,
          outcome: AuditOutcome.DENIED,
        },
      }),
    ]);
    expect(pregDeniedAudit).not.toBeNull();
    expect(childDeniedAudit).not.toBeNull();
  }, 180_000);
});
