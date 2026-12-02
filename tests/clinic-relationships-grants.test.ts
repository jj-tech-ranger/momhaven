import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as decisionPost } from "@/app/api/clinic/relationships/[id]/decision/route";
import { GET as clinicRelationshipsGet } from "@/app/api/clinic/relationships/route";
import { POST as removeStaffPost } from "@/app/api/clinic/staff/[staffId]/remove/route";
import { POST as assignVerifierPost } from "@/app/api/clinic/staff/[staffId]/verifier/route";
import {
  GET as clinicStaffGet,
  POST as createClinicStaffPost,
} from "@/app/api/clinic/staff/route";
import { GET as listClinicsGet } from "@/app/api/clinics/route";
import { POST as revokeGrantPost } from "@/app/api/grants/[id]/revoke/route";
import {
  GET as listGrantsGet,
  POST as createGrantPost,
} from "@/app/api/grants/route";
import {
  GET as listNotificationsGet,
  PATCH as readNotificationPatch,
} from "@/app/api/notifications/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as endRelationshipPost } from "@/app/api/relationships/[id]/end/route";
import {
  GET as listRelationshipsGet,
  POST as createRelationshipPost,
} from "@/app/api/relationships/route";
import {
  AuditOutcome,
  GrantState,
  GrantTargetType,
  NotificationTemplateCode,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { SHARING_NOTICE_VERSION } from "@/lib/consent";
import { hashPassword, hashToken } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/session";

const BASE_URL = "http://localhost:3000";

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

describe("clinic relationships, record grants, notifications, staff management, and verifier transfer", () => {
  const motherEmail = `test.rel.${randomUUID()}@momhaven.test`;
  const tempStaffEmail = `test.staff.${randomUUID()}@momhaven.test`;
  const tempStaffPassword = "TempStaffPassword2026!";

  let motherUserId = "";
  let motherId = "";
  let motherSessionToken = "";

  let clinic1Id = "";
  let clinic1HolderToken = "";

  let clinic2Id = "";
  let clinic2HolderToken = "";
  let clinic2OriginalVerifierStaffId = "";

  let createdStaffUserId = "";
  let createdStaffId = "";

  const createdSessionHashes: string[] = [];

  beforeAll(async () => {
    const [clinic1, clinic2] = await Promise.all([
      prisma.clinicFacility.findFirst({
        where: {
          isSeeded: true,
          name: { startsWith: "Kibera Community Health Centre" },
        },
        select: { id: true, accountHolderUserId: true },
      }),
      prisma.clinicFacility.findFirst({
        where: {
          isSeeded: true,
          name: { startsWith: "Kisumu West MCH Clinic" },
        },
        include: {
          staffIdentities: {
            where: { isActive: true },
            select: { id: true, isDesignatedVerifier: true },
          },
        },
      }),
    ]);

    if (!clinic1 || !clinic2) {
      throw new Error(
        "Seeded partner clinics must exist before running clinic-relationships-grants.test.ts.",
      );
    }

    const originalVerifier = clinic2.staffIdentities.find(
      (item) => item.isDesignatedVerifier,
    );
    if (!originalVerifier) {
      throw new Error(
        "Kisumu West MCH Clinic must have an active designated verifier before running this test.",
      );
    }

    clinic1Id = clinic1.id;
    clinic2Id = clinic2.id;
    clinic2OriginalVerifierStaffId = originalVerifier.id;

    const motherHash = await hashPassword("RelMotherPass2026!");
    const motherUser = await prisma.userAccount.create({
      data: {
        email: motherEmail,
        passwordHash: motherHash,
        role: UserRole.MOTHER,
        emailVerifiedAt: new Date(),
        isActive: true,
      },
    });
    motherUserId = motherUser.id;

    const mother = await prisma.mother.create({
      data: {
        userId: motherUser.id,
        fullName: "Akinyi Relationship Mother",
        dateOfBirth: new Date("1995-03-20T00:00:00.000Z"),
        phone: "+254700000099",
      },
    });
    motherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    const [mSession, c1Session, c2Session] = await Promise.all([
      createSession(motherUser.id),
      createSession(clinic1.accountHolderUserId),
      createSession(clinic2.accountHolderUserId),
    ]);

    motherSessionToken = mSession.rawToken;
    clinic1HolderToken = c1Session.rawToken;
    clinic2HolderToken = c2Session.rawToken;

    createdSessionHashes.push(
      hashToken(motherSessionToken),
      hashToken(clinic1HolderToken),
      hashToken(clinic2HolderToken),
    );
  }, 30_000);

  afterAll(async () => {
    // Guarantee original designated verifier is restored even if a test fails mid-run
    if (clinic2Id && clinic2OriginalVerifierStaffId) {
      await prisma.clinicStaffIdentity.updateMany({
        where: {
          clinicId: clinic2Id,
          isDesignatedVerifier: true,
          id: { not: clinic2OriginalVerifierStaffId },
        },
        data: { isDesignatedVerifier: false },
      });
      await prisma.clinicStaffIdentity.update({
        where: { id: clinic2OriginalVerifierStaffId },
        data: { isDesignatedVerifier: true },
      });
    }

    if (createdStaffId) {
      await prisma.clinicStaffIdentity.updateMany({
        where: { id: createdStaffId, isActive: true },
        data: {
          isActive: false,
          isDesignatedVerifier: false,
          removedAt: new Date(),
        },
      });
    }

    if (createdSessionHashes.length > 0) {
      await prisma.userSession.deleteMany({
        where: { tokenHash: { in: createdSessionHashes } },
      });
    }
    if (motherUserId) {
      await prisma.inAppNotification.deleteMany({
        where: { userId: motherUserId },
      });
    }
    if (motherId) {
      await prisma.reminderPreference.deleteMany({
        where: { motherId },
      });
    }
    const usersToDeactivate = [motherUserId, createdStaffUserId].filter(
      (id) => id.length > 0,
    );
    if (usersToDeactivate.length > 0) {
      await prisma.userAccount.updateMany({
        where: { id: { in: usersToDeactivate } },
        data: { isActive: false },
      });
    }
    await prisma.$disconnect();
  });

  it("enforces clinic connection privacy, PII list audit, explicit grants, revocation, cascade ending, and staff/verifier management", async () => {
    // Setup: Mother creates an active pregnancy to use as grant target
    const pregRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", motherSessionToken, {
        eddDate: "2027-06-15",
      }),
    );
    expect(pregRes.status).toBe(201);
    const pregJson = (await pregRes.json()) as {
      data: { pregnancy: { id: string } };
    };
    const pregnancyId = pregJson.data.pregnancy.id;

    // 1. Mother discovers seeded clinics and submits connection request to Clinic 1
    const clinicsRes = await listClinicsGet(
      authRequest("/api/clinics", "GET", motherSessionToken),
    );
    expect(clinicsRes.status).toBe(200);
    const clinicsJson = (await clinicsRes.json()) as {
      data: { clinics: Array<{ id: string; kmhfrCode: string | null }> };
    };
    expect(
      clinicsJson.data.clinics.some((c) => c.id === clinic1Id),
    ).toBe(true);

    const requestRelRes = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherSessionToken, {
        clinicId: clinic1Id,
      }),
    );
    expect(requestRelRes.status).toBe(201);
    const requestRelJson = (await requestRelRes.json()) as {
      data: { relationship: { id: string; currentState: RelationshipState } };
    };
    const firstRelationshipId = requestRelJson.data.relationship.id;
    expect(requestRelJson.data.relationship.currentState).toBe(
      RelationshipState.PENDING,
    );

    // Duplicate request while PENDING fails (409)
    const dupRelRes = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherSessionToken, {
        clinicId: clinic1Id,
      }),
    );
    expect(dupRelRes.status).toBe(409);

    // 2. AC-18: Clinic 1 pending list exposes ONLY motherName, requestedAt, currentState
    //    AND logs CLINIC_RELATIONSHIP_LIST_VIEWED audit event
    const clinicRelsPendingRes = await clinicRelationshipsGet(
      authRequest("/api/clinic/relationships", "GET", clinic1HolderToken),
    );
    expect(clinicRelsPendingRes.status).toBe(200);
    const clinicRelsPendingJson = (await clinicRelsPendingRes.json()) as {
      data: {
        pending: Array<Record<string, unknown>>;
        approved: Array<Record<string, unknown>>;
      };
    };
    const pendingItem = clinicRelsPendingJson.data.pending.find(
      (item) => item.id === firstRelationshipId,
    );
    expect(pendingItem).toBeDefined();
    expect(pendingItem?.motherName).toBe("Akinyi Relationship Mother");
    expect(typeof pendingItem?.requestedAt).toBe("string");
    expect(pendingItem).not.toHaveProperty("dateOfBirth");
    expect(pendingItem).not.toHaveProperty("email");
    expect(pendingItem).not.toHaveProperty("phone");

    const relListAudit = await prisma.auditEvent.findFirst({
      where: {
        clinicId: clinic1Id,
        actionType: "CLINIC_RELATIONSHIP_LIST_VIEWED",
        outcome: AuditOutcome.SUCCESS,
      },
      orderBy: { occurredAt: "desc" },
    });
    expect(relListAudit).not.toBeNull();

    // 3. Clinic 1 Account Holder approves -> neutral N_1 notification created,
    //    AND assertActiveClinicGrant still returns null (approval alone grants ZERO clinical access)
    const approveRes = await decisionPost(
      authRequest(
        `/api/clinic/relationships/${firstRelationshipId}/decision`,
        "POST",
        clinic1HolderToken,
        { decision: "APPROVED" },
      ),
      { params: Promise.resolve({ id: firstRelationshipId }) },
    );
    expect(approveRes.status).toBe(200);

    const notifsAfterApproveRes = await listNotificationsGet(
      authRequest("/api/notifications", "GET", motherSessionToken),
    );
    expect(notifsAfterApproveRes.status).toBe(200);
    const notifsAfterApproveJson = (await notifsAfterApproveRes.json()) as {
      data: {
        notifications: Array<{
          id: string;
          templateCode: NotificationTemplateCode;
          messageText: string;
        }>;
      };
    };
    const n1Notif = notifsAfterApproveJson.data.notifications.find(
      (n) => n.templateCode === NotificationTemplateCode.N_1,
    );
    expect(n1Notif).toBeDefined();

    if (n1Notif) {
      const markReadRes = await readNotificationPatch(
        authRequest("/api/notifications", "PATCH", motherSessionToken, {
          notificationId: n1Notif.id,
        }),
      );
      expect(markReadRes.status).toBe(200);
    }

    const grantBeforeExplicit = await assertActiveClinicGrant({
      clinicId: clinic1Id,
      targetType: GrantTargetType.PREGNANCY,
      targetId: pregnancyId,
    });
    expect(grantBeforeExplicit).toBeNull();

    // Mismatched sharingNoticeVersion is rejected with 400
    const staleNoticeGrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherSessionToken, {
        relationshipId: firstRelationshipId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: "stale-notice-v0",
      }),
    );
    expect(staleNoticeGrantRes.status).toBe(400);
    const staleNoticeGrantJson = (await staleNoticeGrantRes.json()) as {
      error: { code: string };
    };
    expect(staleNoticeGrantJson.error.code).toBe(
      "INVALID_SHARING_NOTICE_VERSION",
    );

    // 4. Mother issues whole-pregnancy grant -> assertActiveClinicGrant succeeds; duplicate fails (409)
    const createGrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherSessionToken, {
        relationshipId: firstRelationshipId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(createGrantRes.status).toBe(201);
    const createGrantJson = (await createGrantRes.json()) as {
      data: { grant: { id: string; currentState: GrantState } };
    };
    const firstGrantId = createGrantJson.data.grant.id;
    expect(createGrantJson.data.grant.currentState).toBe(GrantState.ACTIVE);

    const activeGrant = await assertActiveClinicGrant({
      clinicId: clinic1Id,
      targetType: GrantTargetType.PREGNANCY,
      targetId: pregnancyId,
    });
    expect(activeGrant).toEqual({
      grantId: firstGrantId,
      relationshipId: firstRelationshipId,
      motherId,
    });

    const dupGrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherSessionToken, {
        relationshipId: firstRelationshipId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(dupGrantRes.status).toBe(409);

    // 5. Mother revokes grant -> assertActiveClinicGrant immediately returns null
    const revokeRes = await revokeGrantPost(
      authRequest(
        `/api/grants/${firstGrantId}/revoke`,
        "POST",
        motherSessionToken,
        {},
      ),
      { params: Promise.resolve({ id: firstGrantId }) },
    );
    expect(revokeRes.status).toBe(200);

    const grantAfterRevoke = await assertActiveClinicGrant({
      clinicId: clinic1Id,
      targetType: GrantTargetType.PREGNANCY,
      targetId: pregnancyId,
    });
    expect(grantAfterRevoke).toBeNull();

    // 6. Mother re-grants, then Clinic 1 Account Holder ends relationship ->
    //    active grant cascades to RELATIONSHIP_ENDED, neutral N_3 sent, assertActiveClinicGrant null
    const regrantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherSessionToken, {
        relationshipId: firstRelationshipId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(regrantRes.status).toBe(201);
    const regrantJson = (await regrantRes.json()) as {
      data: { grant: { id: string } };
    };
    const secondGrantId = regrantJson.data.grant.id;

    const endRelRes = await endRelationshipPost(
      authRequest(
        `/api/relationships/${firstRelationshipId}/end`,
        "POST",
        clinic1HolderToken,
        {},
      ),
      { params: Promise.resolve({ id: firstRelationshipId }) },
    );
    expect(endRelRes.status).toBe(200);
    const endRelJson = (await endRelRes.json()) as {
      data: { endedGrantCount: number };
    };
    expect(endRelJson.data.endedGrantCount).toBe(1);

    const endedGrantRow = await prisma.recordAccessGrant.findUnique({
      where: { id: secondGrantId },
    });
    expect(endedGrantRow?.currentState).toBe(GrantState.RELATIONSHIP_ENDED);

    const notifsAfterEndRes = await listNotificationsGet(
      authRequest("/api/notifications", "GET", motherSessionToken),
    );
    const notifsAfterEndJson = (await notifsAfterEndRes.json()) as {
      data: {
        notifications: Array<{ templateCode: NotificationTemplateCode }>;
      };
    };
    expect(
      notifsAfterEndJson.data.notifications.some(
        (n) => n.templateCode === NotificationTemplateCode.N_3,
      ),
    ).toBe(true);

    const grantAfterEnd = await assertActiveClinicGrant({
      clinicId: clinic1Id,
      targetType: GrantTargetType.PREGNANCY,
      targetId: pregnancyId,
    });
    expect(grantAfterEnd).toBeNull();

    // 7. Mother re-requests Clinic 1 & Account Holder re-approves -> old grants NOT auto-restored
    const secondRelRes = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherSessionToken, {
        clinicId: clinic1Id,
      }),
    );
    expect(secondRelRes.status).toBe(201);
    const secondRelJson = (await secondRelRes.json()) as {
      data: { relationship: { id: string } };
    };
    const secondRelationshipId = secondRelJson.data.relationship.id;

    const reapproveRes = await decisionPost(
      authRequest(
        `/api/clinic/relationships/${secondRelationshipId}/decision`,
        "POST",
        clinic1HolderToken,
        { decision: "APPROVED" },
      ),
      { params: Promise.resolve({ id: secondRelationshipId }) },
    );
    expect(reapproveRes.status).toBe(200);

    const grantAfterReapprove = await assertActiveClinicGrant({
      clinicId: clinic1Id,
      targetType: GrantTargetType.PREGNANCY,
      targetId: pregnancyId,
    });
    expect(grantAfterReapprove).toBeNull();

    const listRelsRes = await listRelationshipsGet(
      authRequest("/api/relationships", "GET", motherSessionToken),
    );
    expect(listRelsRes.status).toBe(200);

    const listGrantsRes = await listGrantsGet(
      authRequest("/api/grants", "GET", motherSessionToken),
    );
    expect(listGrantsRes.status).toBe(200);

    // 8. Staff creation via POST /api/clinic/staff, duplicate email 409,
    //    designated verifier transfer via POST /api/clinic/staff/[staffId]/verifier,
    //    blocking removal of active verifier (409) until reassigned, and removal revoking sessions
    const createStaffRes = await createClinicStaffPost(
      authRequest("/api/clinic/staff", "POST", clinic2HolderToken, {
        fullName: "Faith Njeri",
        professionalTitle: "Registered Midwife",
        email: tempStaffEmail,
        temporaryPassword: tempStaffPassword,
      }),
    );
    expect(createStaffRes.status).toBe(201);
    const createStaffJson = (await createStaffRes.json()) as {
      data: {
        staff: {
          id: string;
          userId: string;
          fullName: string;
          email: string;
          isDesignatedVerifier: boolean;
          isActive: boolean;
        };
      };
    };
    createdStaffId = createStaffJson.data.staff.id;
    createdStaffUserId = createStaffJson.data.staff.userId;
    expect(createStaffJson.data.staff.fullName).toBe(
      "Faith Njeri (Registered Midwife)",
    );
    expect(createStaffJson.data.staff.email).toBe(tempStaffEmail);
    expect(createStaffJson.data.staff.isDesignatedVerifier).toBe(false);
    expect(createStaffJson.data.staff.isActive).toBe(true);

    // Duplicate email rejected with 409
    const dupStaffRes = await createClinicStaffPost(
      authRequest("/api/clinic/staff", "POST", clinic2HolderToken, {
        fullName: "Duplicate Staff",
        email: tempStaffEmail,
        temporaryPassword: tempStaffPassword,
      }),
    );
    expect(dupStaffRes.status).toBe(409);

    const staffListRes = await clinicStaffGet(
      authRequest("/api/clinic/staff", "GET", clinic2HolderToken),
    );
    expect(staffListRes.status).toBe(200);
    const staffListJson = (await staffListRes.json()) as {
      data: { staff: Array<{ id: string; isActive: boolean }> };
    };
    expect(
      staffListJson.data.staff.some(
        (s) => s.id === createdStaffId && s.isActive,
      ),
    ).toBe(true);

    // Issue a live session for the newly created staff member
    const tempStaffSession = await createSession(createdStaffUserId);
    const tempStaffSessionToken = tempStaffSession.rawToken;
    createdSessionHashes.push(hashToken(tempStaffSessionToken));

    const preRemoveMeRes = await meGet(
      authRequest("/api/auth/me", "GET", tempStaffSessionToken),
    );
    expect(preRemoveMeRes.status).toBe(200);

    // Transfer designated verifier to the newly created staff member
    const transferVerifierRes = await assignVerifierPost(
      authRequest(
        `/api/clinic/staff/${createdStaffId}/verifier`,
        "POST",
        clinic2HolderToken,
        {},
      ),
      { params: Promise.resolve({ staffId: createdStaffId }) },
    );
    expect(transferVerifierRes.status).toBe(200);

    const [newVerifierRow, previousVerifierRow] = await Promise.all([
      prisma.clinicStaffIdentity.findUnique({
        where: { id: createdStaffId },
        select: { isDesignatedVerifier: true },
      }),
      prisma.clinicStaffIdentity.findUnique({
        where: { id: clinic2OriginalVerifierStaffId },
        select: { isDesignatedVerifier: true },
      }),
    ]);
    expect(newVerifierRow?.isDesignatedVerifier).toBe(true);
    expect(previousVerifierRow?.isDesignatedVerifier).toBe(false);

    // Removing the active designated verifier while other active staff exist is blocked (409)
    const blockedRemoveVerifierRes = await removeStaffPost(
      authRequest(
        `/api/clinic/staff/${createdStaffId}/remove`,
        "POST",
        clinic2HolderToken,
        {},
      ),
      { params: Promise.resolve({ staffId: createdStaffId }) },
    );
    expect(blockedRemoveVerifierRes.status).toBe(409);
    const blockedRemoveJson = (await blockedRemoveVerifierRes.json()) as {
      error: { code: string };
    };
    expect(blockedRemoveJson.error.code).toBe("ACTIVE_DESIGNATED_VERIFIER");

    // Reassign designated verifier back to the clinic's original verifier
    const restoreVerifierRes = await assignVerifierPost(
      authRequest(
        `/api/clinic/staff/${clinic2OriginalVerifierStaffId}/verifier`,
        "POST",
        clinic2HolderToken,
        {},
      ),
      { params: Promise.resolve({ staffId: clinic2OriginalVerifierStaffId }) },
    );
    expect(restoreVerifierRes.status).toBe(200);

    // Now removing the temporary staff member succeeds (200) and revokes sessions immediately
    const removeStaffRes = await removeStaffPost(
      authRequest(
        `/api/clinic/staff/${createdStaffId}/remove`,
        "POST",
        clinic2HolderToken,
        {},
      ),
      { params: Promise.resolve({ staffId: createdStaffId }) },
    );
    expect(removeStaffRes.status).toBe(200);

    const postRemoveMeRes = await meGet(
      authRequest("/api/auth/me", "GET", tempStaffSessionToken),
    );
    expect(postRemoveMeRes.status).toBe(401);

    const removedLoginRes = await loginPost(
      new Request(`${BASE_URL}/api/auth/login`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: BASE_URL,
        },
        body: JSON.stringify({
          email: tempStaffEmail,
          password: tempStaffPassword,
        }),
      }),
    );
    expect(removedLoginRes.status).toBe(401);
    const removedLoginJson = (await removedLoginRes.json()) as {
      error: { code: string };
    };
    expect(removedLoginJson.error.code).toBe("INVALID_CREDENTIALS");
  }, 90_000);
});
