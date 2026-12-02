import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as correctAncPost } from "@/app/api/pregnancies/[id]/anc/[entryId]/correct/route";
import { GET as listAncGet, POST as createAncPost } from "@/app/api/pregnancies/[id]/anc/route";
import { POST as closePregnancyPost } from "@/app/api/pregnancies/[id]/close/route";
import { POST as correctDatingPost } from "@/app/api/pregnancies/[id]/dating/route";
import { GET as getPregnancyGet } from "@/app/api/pregnancies/[id]/route";
import {
  GET as listPregnanciesGet,
  POST as createPregnancyPost,
} from "@/app/api/pregnancies/route";
import { PregnancyState, RecordOrigin, UserRole } from "@/generated/prisma/client";
import { type Clock, todayInNairobi } from "@/lib/clock";
import { hashPassword } from "@/lib/crypto";
import {
  computeGestationalEstimate,
  formatDateOnly,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { createSession, SESSION_COOKIE_NAME } from "@/lib/session";

const BASE_URL = "http://localhost:3000";

function fixedClock(isoTimestamp: string): Clock {
  return { now: () => new Date(isoTimestamp) };
}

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

describe("computeGestationalEstimate domain rules", () => {
  it("computes completed 7-day weeks in Africa/Nairobi for mother LMP only", () => {
    const clock = fixedClock("2026-11-28T09:00:00.000Z"); // 2026-11-28 in EAT
    const estimate = computeGestationalEstimate({
      state: PregnancyState.ACTIVE,
      motherLmpDate: "2026-09-12", // 77 days before 2026-11-28 -> 11 weeks
      clinicLmpDate: null,
      clock,
    });

    expect(estimate).toEqual({
      weeks: 11,
      basisSource: "MOTHER_REPORTED",
      basisLmpDate: "2026-09-12",
      clinicName: null,
      differsFromMother: false,
    });
  });

  it("returns null when only EDD exists (no LMP)", () => {
    const estimate = computeGestationalEstimate({
      state: PregnancyState.ACTIVE,
      motherLmpDate: null,
      clinicLmpDate: null,
      clock: fixedClock("2026-11-28T09:00:00.000Z"),
    });

    expect(estimate).toBeNull();
  });

  it("prefers clinic LMP when both mother and clinic LMP exist and flags differsFromMother", () => {
    const clock = fixedClock("2026-11-28T09:00:00.000Z");
    const estimate = computeGestationalEstimate({
      state: PregnancyState.ACTIVE,
      motherLmpDate: "2026-09-01",
      clinicLmpDate: "2026-09-08", // 81 days -> 11 completed weeks
      clinicName: "Kibera Community Health Centre",
      clock,
    });

    expect(estimate).toEqual({
      weeks: 11,
      basisSource: "CLINIC_RECORDED",
      basisLmpDate: "2026-09-08",
      clinicName: "Kibera Community Health Centre",
      differsFromMother: true,
    });
  });

  it("returns null when pregnancy is closed", () => {
    const estimate = computeGestationalEstimate({
      state: PregnancyState.ENDED_WITHOUT_LIVE_BIRTH,
      motherLmpDate: "2026-09-01",
      clinicLmpDate: "2026-09-01",
      clock: fixedClock("2026-11-28T09:00:00.000Z"),
    });

    expect(estimate).toBeNull();
  });
});

describe("pregnancy & mother-reported ANC API routes", () => {
  // Note: clinical tables (record_entries, pregnancy_dating_entries, pregnancy_state_history,
  // anc_contacts, audit_events) are append-only by design and enforce PostgreSQL DELETE triggers.
  // This integration test scopes all rows to a unique test email and removes mutable
  // session/preference rows + deactivates the temporary test account in afterAll.
  const testEmail = `test.preg.${randomUUID()}@momhaven.test`;
  let testUserId = "";
  let testMotherId = "";
  let sessionToken = "";

  beforeAll(async () => {
    const passwordHash = await hashPassword("PregnancyPass2026!");
    const user = await prisma.userAccount.create({
      data: {
        email: testEmail,
        passwordHash,
        role: UserRole.MOTHER,
        emailVerifiedAt: new Date(),
        isActive: true,
      },
    });
    testUserId = user.id;

    const mother = await prisma.mother.create({
      data: {
        userId: user.id,
        fullName: "Muthoni Pregnancy Mother",
        dateOfBirth: new Date("1995-07-10T00:00:00.000Z"),
      },
    });
    testMotherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    const session = await createSession(user.id);
    sessionToken = session.rawToken;
  }, 30_000);

  afterAll(async () => {
    if (testMotherId) {
      await prisma.reminderPreference.deleteMany({
        where: { motherId: testMotherId },
      });
    }
    if (testUserId) {
      await prisma.userSession.deleteMany({
        where: { userId: testUserId },
      });
      await prisma.userAccount.update({
        where: { id: testUserId },
        data: { isActive: false },
      });
    }
    await prisma.$disconnect();
  });

  it("enforces pregnancy dating, linked corrections, 3-field mother ANC rules, and pregnancy closure", async () => {
    const todayIso = todayInNairobi();
    const tomorrowIso = addDaysToIsoDate(todayIso, 1);
    const tenWeeksAgoIso = addDaysToIsoDate(todayIso, -70);
    const fiveDaysAgoIso = addDaysToIsoDate(todayIso, -5);
    const threeDaysAgoIso = addDaysToIsoDate(todayIso, -3);
    const futureEddIso = addDaysToIsoDate(todayIso, 180);
    const nextVisitIso = addDaysToIsoDate(todayIso, 28);

    // 1. Creating a pregnancy with future LMP fails (400)
    const futureLmpRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", sessionToken, {
        lmpDate: tomorrowIso,
      }),
    );
    expect(futureLmpRes.status).toBe(400);

    // 2. Creating a pregnancy with EDD only succeeds (201) and gestationalEstimate is null
    const eddOnlyRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", sessionToken, {
        eddDate: futureEddIso,
      }),
    );
    expect(eddOnlyRes.status).toBe(201);
    const eddOnlyJson = (await eddOnlyRes.json()) as {
      data: {
        pregnancy: { id: string; currentState: PregnancyState };
        datingEntry: { entryId: string; lmpDate: string | null; eddDate: string | null };
        gestationalEstimate: null;
      };
    };
    const firstPregnancyId = eddOnlyJson.data.pregnancy.id;
    const initialDatingEntryId = eddOnlyJson.data.datingEntry.entryId;
    expect(eddOnlyJson.data.pregnancy.currentState).toBe(PregnancyState.ACTIVE);
    expect(eddOnlyJson.data.datingEntry.lmpDate).toBeNull();
    expect(eddOnlyJson.data.datingEntry.eddDate).toBe(futureEddIso);
    expect(eddOnlyJson.data.gestationalEstimate).toBeNull();

    // 3. Starting a second ACTIVE pregnancy fails (409)
    const secondActiveRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", sessionToken, {
        eddDate: futureEddIso,
      }),
    );
    expect(secondActiveRes.status).toBe(409);

    // 4. Correcting dating to add a valid past LMP creates a linked correction and computes weeks
    const correctDatingRes = await correctDatingPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/dating`,
        "POST",
        sessionToken,
        {
          lmpDate: tenWeeksAgoIso,
          eddDate: futureEddIso,
          correctionReason: "Added confirmed LMP date from booklet",
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(correctDatingRes.status).toBe(201);
    const correctedDatingJson = (await correctDatingRes.json()) as {
      data: {
        datingEntry: {
          entryId: string;
          predecessorEntryId: string | null;
          lmpDate: string | null;
          isCurrent: boolean;
        };
        gestationalEstimate: {
          weeks: number;
          basisSource: string;
          basisLmpDate: string;
        } | null;
      };
    };
    expect(correctedDatingJson.data.datingEntry.predecessorEntryId).toBe(
      initialDatingEntryId,
    );
    expect(correctedDatingJson.data.datingEntry.isCurrent).toBe(true);
    expect(correctedDatingJson.data.gestationalEstimate).toEqual({
      weeks: 10,
      basisSource: "MOTHER_REPORTED",
      basisLmpDate: tenWeeksAgoIso,
      clinicName: null,
      differsFromMother: false,
    });

    const oldDatingRow = await prisma.pregnancyDatingEntry.findUnique({
      where: { entryId: initialDatingEntryId },
    });
    expect(oldDatingRow?.isCurrent).toBe(false);

    // 5. Mother ANC: clinical field rejected (400); valid 3-field succeeds (201); duplicate fails (409)
    const clinicalFieldRes = await createAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "POST",
        sessionToken,
        {
          contactNumber: 1,
          contactDate: fiveDaysAgoIso,
          bpSystolic: 120,
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(clinicalFieldRes.status).toBe(400);

    const validAncRes = await createAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "POST",
        sessionToken,
        {
          contactNumber: 1,
          contactDate: fiveDaysAgoIso,
          nextVisitDate: nextVisitIso,
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(validAncRes.status).toBe(201);
    const validAncJson = (await validAncRes.json()) as {
      data: {
        ancContact: {
          entryId: string;
          contactNumber: number;
          origin: RecordOrigin;
          verificationStatus: string;
        };
      };
    };
    const originalAncEntryId = validAncJson.data.ancContact.entryId;
    expect(validAncJson.data.ancContact.origin).toBe(
      RecordOrigin.MOTHER_REPORTED,
    );
    expect(validAncJson.data.ancContact.verificationStatus).toBe(
      "NOT_APPLICABLE",
    );

    const duplicateAncRes = await createAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "POST",
        sessionToken,
        {
          contactNumber: 1,
          contactDate: threeDaysAgoIso,
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(duplicateAncRes.status).toBe(409);

    // 6. Correcting Mother-reported ANC contact preserves original and links new entry
    const correctAncRes = await correctAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc/${originalAncEntryId}/correct`,
        "POST",
        sessionToken,
        {
          contactNumber: 1,
          contactDate: threeDaysAgoIso,
          nextVisitDate: nextVisitIso,
          correctionReason: "Entered wrong visit date initially",
        },
      ),
      {
        params: Promise.resolve({
          id: firstPregnancyId,
          entryId: originalAncEntryId,
        }),
      },
    );
    expect(correctAncRes.status).toBe(201);
    const correctedAncJson = (await correctAncRes.json()) as {
      data: {
        ancContact: {
          entryId: string;
          predecessorEntryId: string | null;
          contactDate: string;
          isCurrent: boolean;
        };
      };
    };
    expect(correctedAncJson.data.ancContact.predecessorEntryId).toBe(
      originalAncEntryId,
    );
    expect(correctedAncJson.data.ancContact.contactDate).toBe(threeDaysAgoIso);
    expect(correctedAncJson.data.ancContact.isCurrent).toBe(true);

    const listAncRes = await listAncGet(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "GET",
        sessionToken,
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(listAncRes.status).toBe(200);
    const listAncJson = (await listAncRes.json()) as {
      data: {
        ancContacts: Array<{ entryId: string; isCurrent: boolean }>;
      };
    };
    expect(listAncJson.data.ancContacts).toHaveLength(2);
    expect(
      listAncJson.data.ancContacts.find((c) => c.entryId === originalAncEntryId)
        ?.isCurrent,
    ).toBe(false);

    // 6b. Mother can record ANC contact 9 (beyond the legacy 8-contact limit), while 21 is rejected
    const anc9Res = await createAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "POST",
        sessionToken,
        {
          contactNumber: 9,
          contactDate: todayIso,
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(anc9Res.status).toBe(201);
    const anc9Json = (await anc9Res.json()) as {
      data: { ancContact: { contactNumber: number; origin: RecordOrigin } };
    };
    expect(anc9Json.data.ancContact.contactNumber).toBe(9);
    expect(anc9Json.data.ancContact.origin).toBe(RecordOrigin.MOTHER_REPORTED);

    const anc21Res = await createAncPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/anc`,
        "POST",
        sessionToken,
        {
          contactNumber: 21,
          contactDate: todayIso,
        },
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(anc21Res.status).toBe(400);

    // 7. Closing pregnancy as ENDED_WITHOUT_LIVE_BIRTH removes gestationalEstimate
    //    and allows starting a new ACTIVE pregnancy afterward
    const closeRes = await closePregnancyPost(
      authRequest(
        `/api/pregnancies/${firstPregnancyId}/close`,
        "POST",
        sessionToken,
        {},
      ),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(closeRes.status).toBe(200);
    const closeJson = (await closeRes.json()) as {
      data: { pregnancy: { currentState: PregnancyState; closedAt: string | null } };
    };
    expect(closeJson.data.pregnancy.currentState).toBe(
      PregnancyState.ENDED_WITHOUT_LIVE_BIRTH,
    );
    expect(closeJson.data.pregnancy.closedAt).not.toBeNull();

    const closedDetailRes = await getPregnancyGet(
      authRequest(`/api/pregnancies/${firstPregnancyId}`, "GET", sessionToken),
      { params: Promise.resolve({ id: firstPregnancyId }) },
    );
    expect(closedDetailRes.status).toBe(200);
    const closedDetailJson = (await closedDetailRes.json()) as {
      data: { gestationalEstimate: null };
    };
    expect(closedDetailJson.data.gestationalEstimate).toBeNull();

    const nextPregnancyRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", sessionToken, {
        lmpDate: tenWeeksAgoIso,
      }),
    );
    expect(nextPregnancyRes.status).toBe(201);

    const listAllRes = await listPregnanciesGet(
      authRequest("/api/pregnancies", "GET", sessionToken),
    );
    expect(listAllRes.status).toBe(200);
    const listAllJson = (await listAllRes.json()) as {
      data: { pregnancies: Array<{ id: string }> };
    };
    expect(listAllJson.data.pregnancies).toHaveLength(2);
  }, 90_000);
});
