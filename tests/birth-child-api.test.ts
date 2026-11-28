import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as recordChildDeathPost } from "@/app/api/children/[id]/death/route";
import {
  GET as listGrowthGet,
  POST as createGrowthPost,
} from "@/app/api/children/[id]/growth/route";
import {
  GET as listImmunizationsGet,
  POST as createImmunizationPost,
} from "@/app/api/children/[id]/immunizations/route";
import { GET as getChildGet } from "@/app/api/children/[id]/route";
import {
  GET as listChildrenGet,
  POST as createChildPost,
} from "@/app/api/children/route";
import {
  GET as listBirthReportsGet,
  POST as createBirthReportsPost,
} from "@/app/api/pregnancies/[id]/birth-reports/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as decideProposalPost } from "@/app/api/proposals/[id]/decide/route";
import {
  ChildSex,
  ChildState,
  DuplicateChoice,
  ImmunizationAntigen,
  PregnancyState,
  ProposalState,
  RecordOrigin,
  UserRole,
} from "@/generated/prisma/client";
import {
  computeEffectiveChildState,
  computeElapsedAge,
  computeSixthBirthdayIso,
} from "@/lib/child";
import { type Clock, todayInNairobi } from "@/lib/clock";
import { hashPassword } from "@/lib/crypto";
import { formatDateOnly, parseIsoDateOnly } from "@/lib/pregnancy";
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

function subtractSixYearsIso(isoDate: string): string {
  const [yearStr, monthStr, dayStr] = isoDate.split("-");
  const year = Number(yearStr) - 6;
  const month = Number(monthStr);
  const rawDay = Number(dayStr);
  const day = month === 2 && rawDay === 29 ? 28 : rawDay;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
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

describe("child lifecycle and 6th-birthday domain rules", () => {
  it("computes leap-year 6th birthday cutoff cleanly (2020-02-29 -> 2026-02-28)", () => {
    expect(computeSixthBirthdayIso("2020-02-29")).toBe("2026-02-28");
    expect(computeSixthBirthdayIso("2022-05-14")).toBe("2028-05-14");
  });

  it("derives effective child state across the 6th-birthday boundary and preserves DECEASED", () => {
    expect(
      computeEffectiveChildState(
        ChildState.ACTIVE,
        "2020-02-29",
        fixedClock("2026-02-27T12:00:00.000Z"),
      ),
    ).toBe(ChildState.ACTIVE);

    expect(
      computeEffectiveChildState(
        ChildState.ACTIVE,
        "2020-02-29",
        fixedClock("2026-02-28T00:00:00.000Z"),
      ),
    ).toBe(ChildState.TRACKING_ENDED);

    expect(
      computeEffectiveChildState(
        ChildState.DECEASED,
        "2020-02-29",
        fixedClock("2026-03-01T12:00:00.000Z"),
      ),
    ).toBe(ChildState.DECEASED);
  });

  it("computes elapsed age in completed months and years", () => {
    expect(computeElapsedAge("2025-01-15", "2026-03-20")).toEqual({
      years: 1,
      months: 2,
      totalCompletedMonths: 14,
      label: "1 year, 2 months",
    });
  });
});

describe("birth reports, child proposals, duplicates, immunizations, growth, and death APIs", () => {
  // Clinical tables and audit_events are append-only with PostgreSQL DELETE triggers.
  // This suite scopes all rows to a unique synthetic mother email, removes mutable
  // session/preference rows, and deactivates the temporary account in afterAll.
  const testEmail = `test.child.${randomUUID()}@demo.momhaven.test`;
  let testUserId = "";
  let testMotherId = "";
  let sessionToken = "";

  beforeAll(async () => {
    const passwordHash = await hashPassword("SyntheticChild2026!");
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
        fullName: "Synthetic Child Module Mother",
        dateOfBirth: new Date("1994-04-18T00:00:00.000Z"),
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

  it("enforces birth reports, proposals, duplicate resolution, immunizations, growth, and child death", async () => {
    const todayIso = todayInNairobi();
    const lmpIso = addDaysToIsoDate(todayIso, -280);
    const twoDaysAgoIso = addDaysToIsoDate(todayIso, -2);
    const oneDayAgoIso = addDaysToIsoDate(todayIso, -1);
    const sixYearsAgoIso = subtractSixYearsIso(todayIso);

    // 1. Create active pregnancy
    const pregRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", sessionToken, {
        lmpDate: lmpIso,
      }),
    );
    expect(pregRes.status).toBe(201);
    const pregJson = (await pregRes.json()) as {
      data: { pregnancy: { id: string } };
    };
    const pregnancyId = pregJson.data.pregnancy.id;

    // 2. Submit mixed birth report (1 LIVE_BIRTH + 1 STILLBIRTH)
    const birthRes = await createBirthReportsPost(
      authRequest(
        `/api/pregnancies/${pregnancyId}/birth-reports`,
        "POST",
        sessionToken,
        {
          placeOfBirth: "Kibera Community Health Centre (Synthetic)",
          newborns: [
            {
              birthDate: twoDaysAgoIso,
              birthTime: "08:15",
              modeOfBirth: "Spontaneous vaginal delivery",
              outcome: "LIVE_BIRTH",
              provisionalName: "Baby Amina",
              sex: "FEMALE",
            },
            {
              birthDate: twoDaysAgoIso,
              birthTime: "08:25",
              modeOfBirth: "Spontaneous vaginal delivery",
              outcome: "STILLBIRTH",
              sex: "MALE",
            },
          ],
        },
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(birthRes.status).toBe(201);
    const birthJson = (await birthRes.json()) as {
      data: {
        pregnancyState: PregnancyState;
        reports: Array<{ id: string }>;
        proposals: Array<{
          id: string;
          state: ProposalState;
          provisionalName: string | null;
        }>;
      };
    };
    expect(birthJson.data.pregnancyState).toBe(PregnancyState.CLOSED_WITH_BIRTH);
    expect(birthJson.data.reports).toHaveLength(2);
    expect(birthJson.data.proposals).toHaveLength(1);
    const firstProposal = birthJson.data.proposals[0];
    if (!firstProposal) {
      throw new Error("Expected a pending child profile proposal");
    }
    expect(firstProposal.state).toBe(ProposalState.PENDING);
    const proposalId = firstProposal.id;

    // Verify GET birth reports endpoint reflects both outcomes and single proposal
    const getBirthRes = await listBirthReportsGet(
      authRequest(
        `/api/pregnancies/${pregnancyId}/birth-reports`,
        "GET",
        sessionToken,
      ),
      { params: Promise.resolve({ id: pregnancyId }) },
    );
    expect(getBirthRes.status).toBe(200);
    const getBirthJson = (await getBirthRes.json()) as {
      data: {
        newbornOutcomes: Array<{ id: string }>;
        reports: Array<{ id: string }>;
        proposals: Array<{ id: string }>;
      };
    };
    expect(getBirthJson.data.newbornOutcomes).toHaveLength(2);
    expect(getBirthJson.data.reports).toHaveLength(2);
    expect(getBirthJson.data.proposals).toHaveLength(1);

    // 3. Confirm PENDING proposal -> creates ACTIVE child; re-confirm fails (409)
    const confirmRes = await decideProposalPost(
      authRequest(`/api/proposals/${proposalId}/decide`, "POST", sessionToken, {
        decision: "CONFIRMED",
        fullName: "Amina Wanjiku",
        sex: "FEMALE",
        birthWeightG: 3200,
        birthLengthCm: 50.2,
      }),
      { params: Promise.resolve({ id: proposalId }) },
    );
    expect(confirmRes.status).toBe(200);
    const confirmJson = (await confirmRes.json()) as {
      data: {
        proposal: { state: ProposalState };
        childProfile: {
          id: string;
          currentState: ChildState;
          fullName: string | null;
          sex: ChildSex;
        } | null;
      };
    };
    expect(confirmJson.data.proposal.state).toBe(ProposalState.CONFIRMED);
    if (!confirmJson.data.childProfile) {
      throw new Error("Expected confirmed child profile");
    }
    expect(confirmJson.data.childProfile.currentState).toBe(ChildState.ACTIVE);
    expect(confirmJson.data.childProfile.fullName).toBe("Amina Wanjiku");
    const confirmedChildId = confirmJson.data.childProfile.id;

    const reconfirmRes = await decideProposalPost(
      authRequest(`/api/proposals/${proposalId}/decide`, "POST", sessionToken, {
        decision: "CONFIRMED",
      }),
      { params: Promise.resolve({ id: proposalId }) },
    );
    expect(reconfirmRes.status).toBe(409);

    // 4. Adding existing child with same DOB & sex returns 409 POSSIBLE_DUPLICATE_CHILD
    const duplicateCheckRes = await createChildPost(
      authRequest("/api/children", "POST", sessionToken, {
        fullName: "Amina Duplicate",
        sex: "FEMALE",
        dateOfBirth: twoDaysAgoIso,
      }),
    );
    expect(duplicateCheckRes.status).toBe(409);
    const duplicateCheckJson = (await duplicateCheckRes.json()) as {
      data: { matches: Array<{ id: string; kind: string }> };
      error: { code: string };
    };
    expect(duplicateCheckJson.error.code).toBe("POSSIBLE_DUPLICATE_CHILD");
    expect(
      duplicateCheckJson.data.matches.some((m) => m.id === confirmedChildId),
    ).toBe(true);

    // 5. Submitting SAME_CHILD logs resolution without creating a new child
    const sameChildRes = await createChildPost(
      authRequest("/api/children", "POST", sessionToken, {
        fullName: "Amina Duplicate",
        sex: "FEMALE",
        dateOfBirth: twoDaysAgoIso,
        duplicateResolution: {
          choice: "SAME_CHILD",
          reason: "Already created from confirmed birth proposal",
          matchedChildId: confirmedChildId,
        },
      }),
    );
    expect(sameChildRes.status).toBe(200);
    const sameChildJson = (await sameChildRes.json()) as {
      data: { created: boolean; resolution: string };
    };
    expect(sameChildJson.data.created).toBe(false);
    expect(sameChildJson.data.resolution).toBe("SAME_CHILD");

    const sameResolutionRow = await prisma.duplicateChildResolution.findFirst({
      where: {
        motherId: testMotherId,
        choice: DuplicateChoice.SAME_CHILD,
        matchedChildId: confirmedChildId,
      },
    });
    expect(sameResolutionRow).not.toBeNull();
    expect(sameResolutionRow?.createdChildId).toBeNull();

    // 6. Submitting DIFFERENT_CHILD creates a second independent child and logs resolution
    const diffChildRes = await createChildPost(
      authRequest("/api/children", "POST", sessionToken, {
        fullName: "Zuri Wanjiku",
        sex: "FEMALE",
        dateOfBirth: twoDaysAgoIso,
        duplicateResolution: {
          choice: "DIFFERENT_CHILD",
          reason: "Twin sibling registered separately",
          matchedChildId: confirmedChildId,
        },
      }),
    );
    expect(diffChildRes.status).toBe(201);
    const diffChildJson = (await diffChildRes.json()) as {
      data: { created: boolean; childProfile: { id: string } };
    };
    expect(diffChildJson.data.created).toBe(true);
    expect(diffChildJson.data.childProfile.id).not.toBe(confirmedChildId);

    const diffResolutionRow = await prisma.duplicateChildResolution.findFirst({
      where: {
        motherId: testMotherId,
        choice: DuplicateChoice.DIFFERENT_CHILD,
        createdChildId: diffChildJson.data.childProfile.id,
      },
    });
    expect(diffResolutionRow).not.toBeNull();

    // 7. Adding a child >= 6 years old fails (400)
    const tooOldRes = await createChildPost(
      authRequest("/api/children", "POST", sessionToken, {
        fullName: "Older Child",
        sex: "MALE",
        dateOfBirth: sixYearsAgoIso,
      }),
    );
    expect(tooOldRes.status).toBe(400);

    // 8. Record allowlist immunization (BCG)
    const immRes = await createImmunizationPost(
      authRequest(
        `/api/children/${confirmedChildId}/immunizations`,
        "POST",
        sessionToken,
        {
          antigen: "BCG",
          doseLabel: "Birth dose",
          dateGiven: twoDaysAgoIso,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(immRes.status).toBe(201);
    const immJson = (await immRes.json()) as {
      data: {
        immunization: {
          antigen: ImmunizationAntigen;
          origin: RecordOrigin;
          verificationStatus: string;
        };
      };
    };
    expect(immJson.data.immunization.antigen).toBe(ImmunizationAntigen.BCG);
    expect(immJson.data.immunization.origin).toBe(RecordOrigin.MOTHER_REPORTED);
    expect(immJson.data.immunization.verificationStatus).toBe("NOT_APPLICABLE");

    const listImmRes = await listImmunizationsGet(
      authRequest(
        `/api/children/${confirmedChildId}/immunizations`,
        "GET",
        sessionToken,
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(listImmRes.status).toBe(200);
    const listImmJson = (await listImmRes.json()) as {
      data: { immunizations: Array<{ id: string }> };
    };
    expect(listImmJson.data.immunizations).toHaveLength(1);

    // 9. Record valid growth measurement (weight only)
    const growthRes = await createGrowthPost(
      authRequest(
        `/api/children/${confirmedChildId}/growth`,
        "POST",
        sessionToken,
        {
          measuredDate: oneDayAgoIso,
          weightKg: 3.35,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(growthRes.status).toBe(201);
    const growthJson = (await growthRes.json()) as {
      data: {
        measurement: {
          weightKg: number | null;
          lengthHeightCm: number | null;
          completedMonthsAtMeasurement: number;
        };
      };
    };
    expect(growthJson.data.measurement.weightKg).toBe(3.35);
    expect(growthJson.data.measurement.lengthHeightCm).toBeNull();
    expect(growthJson.data.measurement.completedMonthsAtMeasurement).toBe(0);

    const listGrowthRes = await listGrowthGet(
      authRequest(
        `/api/children/${confirmedChildId}/growth`,
        "GET",
        sessionToken,
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(listGrowthRes.status).toBe(200);
    const listGrowthJson = (await listGrowthRes.json()) as {
      data: { measurements: Array<{ id: string }> };
    };
    expect(listGrowthJson.data.measurements).toHaveLength(1);

    // Verify GET /api/children and GET /api/children/[id]
    const listChildrenRes = await listChildrenGet(
      authRequest("/api/children", "GET", sessionToken),
    );
    expect(listChildrenRes.status).toBe(200);
    const listChildrenJson = (await listChildrenRes.json()) as {
      data: {
        children: Array<{ id: string }>;
        proposals: Array<{ id: string }>;
      };
    };
    expect(listChildrenJson.data.children).toHaveLength(2);
    expect(listChildrenJson.data.proposals).toHaveLength(0);

    const childDetailRes = await getChildGet(
      authRequest(`/api/children/${confirmedChildId}`, "GET", sessionToken),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(childDetailRes.status).toBe(200);
    const childDetailJson = (await childDetailRes.json()) as {
      data: {
        immunizations: Array<{ id: string }>;
        growthMeasurements: Array<{ id: string }>;
      };
    };
    expect(childDetailJson.data.immunizations).toHaveLength(1);
    expect(childDetailJson.data.growthMeasurements).toHaveLength(1);

    // 10. Growth measurement with both weightKg and lengthHeightCm empty fails (400)
    const emptyGrowthRes = await createGrowthPost(
      authRequest(
        `/api/children/${confirmedChildId}/growth`,
        "POST",
        sessionToken,
        {
          measuredDate: oneDayAgoIso,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(emptyGrowthRes.status).toBe(400);

    // 11. Growth measurement dated on/after child's 6th birthday fails (400)
    const sixthBdayIso = computeSixthBirthdayIso(twoDaysAgoIso);
    const afterSixthGrowthRes = await createGrowthPost(
      authRequest(
        `/api/children/${confirmedChildId}/growth`,
        "POST",
        sessionToken,
        {
          measuredDate: sixthBdayIso,
          weightKg: 18.5,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(afterSixthGrowthRes.status).toBe(400);

    // 12. Record child death -> DECEASED; subsequent immunizations & growth fail (409)
    const deathRes = await recordChildDeathPost(
      authRequest(
        `/api/children/${confirmedChildId}/death`,
        "POST",
        sessionToken,
        {
          effectiveDate: todayIso,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(deathRes.status).toBe(200);
    const deathJson = (await deathRes.json()) as {
      data: { childState: ChildState; entryId: string };
    };
    expect(deathJson.data.childState).toBe(ChildState.DECEASED);
    expect(deathJson.data.entryId).toBeTruthy();

    const postDeathImmRes = await createImmunizationPost(
      authRequest(
        `/api/children/${confirmedChildId}/immunizations`,
        "POST",
        sessionToken,
        {
          antigen: "ORAL_POLIO",
          doseLabel: "Birth dose",
          dateGiven: todayIso,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(postDeathImmRes.status).toBe(409);

    const postDeathGrowthRes = await createGrowthPost(
      authRequest(
        `/api/children/${confirmedChildId}/growth`,
        "POST",
        sessionToken,
        {
          measuredDate: todayIso,
          weightKg: 3.4,
        },
      ),
      { params: Promise.resolve({ id: confirmedChildId }) },
    );
    expect(postDeathGrowthRes.status).toBe(409);
  }, 90_000);
});
