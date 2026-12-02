import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { POST as decideRelationshipPost } from "@/app/api/clinic/relationships/[id]/decision/route";
import { POST as recordAttendancePost } from "@/app/api/clinic/reminders/[id]/attendance/route";
import {
  GET as listClinicRemindersGet,
  POST as createClinicReminderPost,
} from "@/app/api/clinic/reminders/route";
import { POST as createGrantPost } from "@/app/api/grants/route";
import { POST as lifecycleSweepPost } from "@/app/api/internal/lifecycle/sweep/route";
import { POST as dispatchRemindersPost } from "@/app/api/internal/reminders/dispatch/route";
import { POST as createPregnancyPost } from "@/app/api/pregnancies/route";
import { POST as createRelationshipPost } from "@/app/api/relationships/route";
import {
  GET as getReminderPreferencesGet,
  PATCH as patchReminderPreferencesPatch,
} from "@/app/api/reminder-preferences/route";
import { POST as completeReminderPost } from "@/app/api/reminders/[id]/complete/route";
import { PATCH as patchReminderPatch } from "@/app/api/reminders/[id]/route";
import {
  GET as listRemindersGet,
  POST as createReminderPost,
} from "@/app/api/reminders/route";
import {
  DeliveryState,
  ReminderChannel,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { SHARING_NOTICE_VERSION } from "@/lib/clinic-access";
import { todayInNairobi } from "@/lib/clock";
import { hashPassword, hashToken } from "@/lib/crypto";
import { formatDateOnly, parseIsoDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import {
  buildNeutralReminderEmail,
  computeNotifyAt,
  isWithinQuietHours,
} from "@/lib/reminders";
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

function cronRequest(
  path: string,
  cronSecret: string,
  body?: Record<string, unknown>,
): Request {
  const headers: Record<string, string> = {
    "x-cron-secret": cronSecret,
  };
  if (body !== undefined) {
    headers["content-type"] = "application/json";
  }
  return new Request(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("reminders domain helpers", () => {
  it("computes notifyAt as 09:00 Africa/Nairobi (06:00 UTC) on the day prior", () => {
    const visit = new Date("2026-12-10T11:30:00+03:00");
    const notifyAt = computeNotifyAt(visit);
    expect(notifyAt.toISOString()).toBe("2026-12-09T06:00:00.000Z");
  });

  it("evaluates overnight and same-day quiet hours accurately", () => {
    expect(isWithinQuietHours("22:30", "21:00", "07:00")).toBe(true);
    expect(isWithinQuietHours("06:15", "21:00", "07:00")).toBe(true);
    expect(isWithinQuietHours("09:00", "21:00", "07:00")).toBe(false);
    expect(isWithinQuietHours("14:00", "13:00", "15:00")).toBe(true);
    expect(isWithinQuietHours("15:00", "13:00", "15:00")).toBe(false);
  });

  it("builds exact Appendix C E-1 neutral reminder email with zero clinical details", () => {
    const email = buildNeutralReminderEmail("2026-12-10");
    expect(email.subject).toBe("A reminder from MomHaven");
    expect(email.text).toBe(
      "You have a reminder for 2026-12-10. Open MomHaven to see the details.",
    );
    const combined = `${email.subject} ${email.text}`.toLowerCase();
    expect(combined).not.toContain("pregnancy");
    expect(combined).not.toContain("child");
    expect(combined).not.toContain("anc");
    expect(combined).not.toContain("vaccine");
    expect(combined).not.toContain("clinic");
  });
});

describe("reminders, preferences, clinic attendance, dispatch, and lifecycle sweep APIs", () => {
  const testMotherEmail = `test.rem.${randomUUID()}@momhaven.test`;
  let motherUserId = "";
  let motherId = "";
  let motherToken = "";

  let clinic1Id = "";
  let adminKiberaToken = "";
  let clinicianDavidToken = "";
  let nurseGraceToken = "";

  const createdSessionHashes: string[] = [];
  const originalCronSecret = process.env.CRON_SECRET;
  let activeCronSecret = "";

  async function issueTrackedSession(userId: string): Promise<string> {
    const session = await createSession(userId);
    createdSessionHashes.push(hashToken(session.rawToken));
    return session.rawToken;
  }

  beforeAll(async () => {
    if (!process.env.CRON_SECRET) {
      process.env.CRON_SECRET = `test-cron-${randomUUID()}`;
    }
    activeCronSecret = process.env.CRON_SECRET;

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

    const clinicianDavid = clinic1?.staffIdentities.find(
      (s) => s.fullName === "David Kamau",
    );
    const nurseGrace = clinic2?.staffIdentities.find(
      (s) => s.fullName === "Grace Wanjiku",
    );

    if (!clinic1 || !clinicianDavid || !nurseGrace) {
      throw new Error(
        "Seeded partner clinics and staff must exist before running reminders-api.test.ts",
      );
    }

    clinic1Id = clinic1.id;

    const passwordHash = await hashPassword("ReminderPass2026!");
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
        fullName: "Njeri Reminder Mother",
        dateOfBirth: new Date("1995-03-15T00:00:00.000Z"),
      },
    });
    motherId = mother.id;

    await prisma.reminderPreference.create({
      data: { motherId: mother.id },
    });

    [motherToken, adminKiberaToken, clinicianDavidToken, nurseGraceToken] =
      await Promise.all([
        issueTrackedSession(motherUser.id),
        issueTrackedSession(clinic1.accountHolderUserId),
        issueTrackedSession(clinicianDavid.userId),
        issueTrackedSession(nurseGrace.userId),
      ]);
  }, 30_000);

  afterAll(async () => {
    if (originalCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = originalCronSecret;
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
    if (motherUserId) {
      await prisma.userAccount.update({
        where: { id: motherUserId },
        data: { isActive: false },
      });
    }
    await prisma.$disconnect();
  });

  it("enforces reminder lifecycle, completion vs attendance separation, future attendance rejection, clinic isolation, preferences privacy, dispatch idempotency, and sweep", async () => {
    const todayIso = todayInNairobi();
    const lmpIso = addDaysToIsoDate(todayIso, -90);
    const inFiveDays = addDaysToIsoDate(todayIso, 5);
    const inFourDays = addDaysToIsoDate(todayIso, 4);
    const inSixDays = addDaysToIsoDate(todayIso, 6);
    const inSevenDays = addDaysToIsoDate(todayIso, 7);
    const inTenDays = addDaysToIsoDate(todayIso, 10);
    const inNineDays = addDaysToIsoDate(todayIso, 9);
    const inElevenDays = addDaysToIsoDate(todayIso, 11);
    const inTwelveDays = addDaysToIsoDate(todayIso, 12);
    const threeDaysAgo = addDaysToIsoDate(todayIso, -3);

    // 1. Mother creates active pregnancy
    const pregRes = await createPregnancyPost(
      authRequest("/api/pregnancies", "POST", motherToken, { lmpDate: lmpIso }),
    );
    expect(pregRes.status).toBe(201);
    const pregJson = (await pregRes.json()) as {
      data: { pregnancy: { id: string } };
    };
    const pregnancyId = pregJson.data.pregnancy.id;

    // 2. Mother creates a pregnancy reminder -> PLANNED, notifyAt 09:00 EAT day prior
    const createRemRes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "ANC checkup preparation",
        visitScheduledFor: `${inFiveDays}T10:00:00+03:00`,
      }),
    );
    expect(createRemRes.status).toBe(201);
    const createRemJson = (await createRemRes.json()) as {
      data: {
        reminder: { id: string; state: ReminderPlanState; notifyAt: string };
        isPastDate: boolean;
      };
    };
    const originalPlanId = createRemJson.data.reminder.id;
    expect(createRemJson.data.reminder.state).toBe(ReminderPlanState.PLANNED);
    expect(createRemJson.data.reminder.notifyAt).toBe(
      `${inFourDays}T06:00:00.000Z`,
    );
    expect(createRemJson.data.isPastDate).toBe(false);

    // 3. Rescheduling supersedes old plan and creates new PLANNED plan
    const rescheduleRes = await patchReminderPatch(
      authRequest(`/api/reminders/${originalPlanId}`, "PATCH", motherToken, {
        action: "RESCHEDULE",
        visitScheduledFor: `${inSixDays}T11:00:00+03:00`,
      }),
      { params: Promise.resolve({ id: originalPlanId }) },
    );
    expect(rescheduleRes.status).toBe(200);
    const rescheduleJson = (await rescheduleRes.json()) as {
      data: { reminder: { id: string }; supersededPlanId: string };
    };
    const rescheduledPlanId = rescheduleJson.data.reminder.id;
    expect(rescheduleJson.data.supersededPlanId).toBe(originalPlanId);

    const oldPlanRow = await prisma.reminderPlan.findUnique({
      where: { id: originalPlanId },
    });
    expect(oldPlanRow?.state).toBe(ReminderPlanState.SUPERSEDED);
    expect(oldPlanRow?.supersededByPlanId).toBe(rescheduledPlanId);

    // 4. Mother marks reminder done -> mother_completions created, separate from clinic_attendances
    const completeRes = await completeReminderPost(
      authRequest(
        `/api/reminders/${rescheduledPlanId}/complete`,
        "POST",
        motherToken,
        {},
      ),
      { params: Promise.resolve({ id: rescheduledPlanId }) },
    );
    expect(completeRes.status).toBe(201);

    const completionRow = await prisma.motherCompletion.findUnique({
      where: { planId: rescheduledPlanId },
    });
    const attendanceOnMotherPlan = await prisma.clinicAttendance.findUnique({
      where: { planId: rescheduledPlanId },
    });
    expect(completionRow).not.toBeNull();
    expect(attendanceOnMotherPlan).toBeNull();

    // 5. Connect & grant pregnancy to Clinic 1
    const relRes = await createRelationshipPost(
      authRequest("/api/relationships", "POST", motherToken, {
        clinicId: clinic1Id,
      }),
    );
    expect(relRes.status).toBe(201);
    const relJson = (await relRes.json()) as {
      data: { relationship: { id: string } };
    };
    const relId = relJson.data.relationship.id;

    const approveRes = await decideRelationshipPost(
      authRequest(
        `/api/clinic/relationships/${relId}/decision`,
        "POST",
        adminKiberaToken,
        { decision: "APPROVED" },
      ),
      { params: Promise.resolve({ id: relId }) },
    );
    expect(approveRes.status).toBe(200);

    const grantRes = await createGrantPost(
      authRequest("/api/grants", "POST", motherToken, {
        relationshipId: relId,
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        sharingNoticeAcknowledged: true,
        sharingNoticeVersion: SHARING_NOTICE_VERSION,
      }),
    );
    expect(grantRes.status).toBe(201);

    // 6. Clinic 1 creates a clinic-entered next-visit reminder & validates attendance chronology
    const clinicRemRes = await createClinicReminderPost(
      authRequest("/api/clinic/reminders", "POST", clinicianDavidToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "ANC Follow-up Visit 2",
        visitScheduledFor: `${inSevenDays}T09:30:00+03:00`,
      }),
    );
    expect(clinicRemRes.status).toBe(201);
    const clinicRemJson = (await clinicRemRes.json()) as {
      data: { reminder: { id: string } };
    };
    const clinicPlanId = clinicRemJson.data.reminder.id;

    // Future attendance timestamps MUST be rejected with 400
    const futureAttendedAt = new Date(
      Date.now() + 2 * 60 * 60 * 1000,
    ).toISOString();
    const futureAttendRes = await recordAttendancePost(
      authRequest(
        `/api/clinic/reminders/${clinicPlanId}/attendance`,
        "POST",
        clinicianDavidToken,
        { attendedAt: futureAttendedAt },
      ),
      { params: Promise.resolve({ id: clinicPlanId }) },
    );
    expect(futureAttendRes.status).toBe(400);

    // Both mother completion and clinic attendance exist independently
    const motherCompleteClinicPlanRes = await completeReminderPost(
      authRequest(
        `/api/reminders/${clinicPlanId}/complete`,
        "POST",
        motherToken,
        {},
      ),
      { params: Promise.resolve({ id: clinicPlanId }) },
    );
    expect(motherCompleteClinicPlanRes.status).toBe(201);

    const clinicAttendRes = await recordAttendancePost(
      authRequest(
        `/api/clinic/reminders/${clinicPlanId}/attendance`,
        "POST",
        clinicianDavidToken,
        {},
      ),
      { params: Promise.resolve({ id: clinicPlanId }) },
    );
    expect(clinicAttendRes.status).toBe(201);

    // Duplicate attendance submission returns 409 Conflict
    const dupAttendRes = await recordAttendancePost(
      authRequest(
        `/api/clinic/reminders/${clinicPlanId}/attendance`,
        "POST",
        clinicianDavidToken,
        {},
      ),
      { params: Promise.resolve({ id: clinicPlanId }) },
    );
    expect(dupAttendRes.status).toBe(409);

    const motherListRes = await listRemindersGet(
      authRequest("/api/reminders", "GET", motherToken),
    );
    expect(motherListRes.status).toBe(200);
    const motherListJson = (await motherListRes.json()) as {
      data: {
        reminders: Array<{
          id: string;
          sourceLabel: string;
          creatingClinic: { id: string; name: string } | null;
          motherCompletion: { id: string } | null;
          clinicAttendances: Array<{ id: string; clinicId: string }>;
        }>;
      };
    };
    const clinicPlanInMotherView = motherListJson.data.reminders.find(
      (r) => r.id === clinicPlanId,
    );
    expect(clinicPlanInMotherView?.sourceLabel).toBe("Clinic-entered");
    expect(clinicPlanInMotherView?.creatingClinic?.id).toBe(clinic1Id);
    expect(clinicPlanInMotherView?.motherCompletion).not.toBeNull();
    expect(clinicPlanInMotherView?.clinicAttendances).toHaveLength(1);

    // Clinic 2 (Grace Wanjiku) cannot see Clinic 1's reminder
    const clinic2RemindersRes = await listClinicRemindersGet(
      authRequest("/api/clinic/reminders", "GET", nurseGraceToken),
    );
    expect(clinic2RemindersRes.status).toBe(200);
    const clinic2RemindersJson = (await clinic2RemindersRes.json()) as {
      data: { reminders: Array<{ id: string }> };
    };
    expect(
      clinic2RemindersJson.data.reminders.some((r) => r.id === clinicPlanId),
    ).toBe(false);

    // 7. Clinic attempting GET /api/reminder-preferences receives 403
    const clinicPrefsRes = await getReminderPreferencesGet(
      authRequest("/api/reminder-preferences", "GET", clinicianDavidToken),
    );
    expect(clinicPrefsRes.status).toBe(403);

    // 8. Dispatch tests (quiet hours, opted out, past date, active send + idempotency)
    const unauthDispatch = await dispatchRemindersPost(
      new Request(`${BASE_URL}/api/internal/reminders/dispatch`, {
        method: "POST",
      }),
    );
    expect(unauthDispatch.status).toBe(401);

    // Plan A: scheduled in 10 days (notifyAt = day +9 at 09:00 EAT)
    const planARes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Dispatch Quiet & Send Test",
        visitScheduledFor: `${inTenDays}T10:00:00+03:00`,
      }),
    );
    expect(planARes.status).toBe(201);
    const planAId = (
      (await planARes.json()) as { data: { reminder: { id: string } } }
    ).data.reminder.id;

    // 8a. During quiet hours (22:00 EAT on day +9) -> DEFERRED
    const quietDispatchRes = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${inNineDays}T22:00:00+03:00`,
      }),
    );
    expect(quietDispatchRes.status).toBe(200);
    const planAAttemptsAfterQuiet =
      await prisma.reminderDeliveryAttempt.findMany({
        where: { planId: planAId, channel: ReminderChannel.EMAIL },
      });
    expect(
      planAAttemptsAfterQuiet.some(
        (a) => a.deliveryState === DeliveryState.DEFERRED,
      ),
    ).toBe(true);
    expect(
      planAAttemptsAfterQuiet.some(
        (a) => a.deliveryState === DeliveryState.SENT,
      ),
    ).toBe(false);

    // 8b. When optedOut: true -> NOT_SENT_OPT_OUT
    const optOutRes = await patchReminderPreferencesPatch(
      authRequest("/api/reminder-preferences", "PATCH", motherToken, {
        optedOut: true,
      }),
    );
    expect(optOutRes.status).toBe(200);

    const planOptOutRes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Opt-out Dispatch Test",
        visitScheduledFor: `${inElevenDays}T10:00:00+03:00`,
      }),
    );
    expect(planOptOutRes.status).toBe(201);
    const planOptOutId = (
      (await planOptOutRes.json()) as { data: { reminder: { id: string } } }
    ).data.reminder.id;

    const optOutDispatchRes = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${inTenDays}T09:05:00+03:00`,
      }),
    );
    expect(optOutDispatchRes.status).toBe(200);
    const optOutAttempts = await prisma.reminderDeliveryAttempt.findMany({
      where: { planId: planOptOutId, channel: ReminderChannel.EMAIL },
    });
    expect(
      optOutAttempts.some(
        (a) => a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT,
      ),
    ).toBe(true);

    // Restore optedOut: false for subsequent active dispatch tests
    const optInRes = await patchReminderPreferencesPatch(
      authRequest("/api/reminder-preferences", "PATCH", motherToken, {
        optedOut: false,
      }),
    );
    expect(optInRes.status).toBe(200);

    // 8c. Past-date reminder -> NOT_SENT_PAST_DATE
    const planPastRes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Past Date Reminder",
        visitScheduledFor: `${threeDaysAgo}T10:00:00+03:00`,
      }),
    );
    expect(planPastRes.status).toBe(201);
    const planPastJson = (await planPastRes.json()) as {
      data: { reminder: { id: string }; isPastDate: boolean };
    };
    const planPastId = planPastJson.data.reminder.id;
    expect(planPastJson.data.isPastDate).toBe(true);

    const pastDispatchRes = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${todayIso}T09:05:00+03:00`,
      }),
    );
    expect(pastDispatchRes.status).toBe(200);
    const pastAttempts = await prisma.reminderDeliveryAttempt.findMany({
      where: { planId: planPastId, channel: ReminderChannel.EMAIL },
    });
    expect(
      pastAttempts.some(
        (a) => a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
      ),
    ).toBe(true);

    // 8d. Active & outside quiet hours (09:05 EAT) -> SENT, and re-running is idempotent
    const sendPlanRes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Active Dispatch Idempotency Test",
        visitScheduledFor: `${inTenDays}T11:00:00+03:00`,
      }),
    );
    expect(sendPlanRes.status).toBe(201);
    const sendPlanId = (
      (await sendPlanRes.json()) as { data: { reminder: { id: string } } }
    ).data.reminder.id;

    const activeDispatch1 = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${inNineDays}T09:05:00+03:00`,
      }),
    );
    expect(activeDispatch1.status).toBe(200);

    const activeDispatch2 = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${inNineDays}T09:10:00+03:00`,
      }),
    );
    expect(activeDispatch2.status).toBe(200);

    const sentAttempts = await prisma.reminderDeliveryAttempt.findMany({
      where: {
        planId: sendPlanId,
        channel: ReminderChannel.EMAIL,
        deliveryState: DeliveryState.SENT,
      },
    });
    expect(sentAttempts).toHaveLength(1);

    const sentInAppAttempts = await prisma.reminderDeliveryAttempt.findMany({
      where: {
        planId: sendPlanId,
        channel: ReminderChannel.IN_APP,
        deliveryState: DeliveryState.SENT,
      },
    });
    expect(sentInAppAttempts).toHaveLength(1);

    const expectedReminderMessage = `You have a reminder for ${inTenDays}. Open MomHaven to see the details.`;
    const reminderInAppNotifications = await prisma.inAppNotification.findMany({
      where: {
        userId: motherUserId,
        messageText: expectedReminderMessage,
      },
    });
    expect(reminderInAppNotifications).toHaveLength(1);

    // 8e. Reminders already marked done by mother or attended at clinic are NOT dispatched
    const motherDonePlanRes = await createReminderPost(
      authRequest("/api/reminders", "POST", motherToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Mother Completed Before Dispatch",
        visitScheduledFor: `${inTwelveDays}T09:00:00+03:00`,
      }),
    );
    expect(motherDonePlanRes.status).toBe(201);
    const motherDonePlanId = (
      (await motherDonePlanRes.json()) as {
        data: { reminder: { id: string } };
      }
    ).data.reminder.id;

    const markDoneBeforeDispatchRes = await completeReminderPost(
      authRequest(
        `/api/reminders/${motherDonePlanId}/complete`,
        "POST",
        motherToken,
        {},
      ),
      { params: Promise.resolve({ id: motherDonePlanId }) },
    );
    expect(markDoneBeforeDispatchRes.status).toBe(201);

    const clinicAttendedOnlyRes = await createClinicReminderPost(
      authRequest("/api/clinic/reminders", "POST", clinicianDavidToken, {
        targetType: "PREGNANCY",
        targetId: pregnancyId,
        title: "Clinic Attended Before Dispatch",
        visitScheduledFor: `${inTwelveDays}T10:30:00+03:00`,
      }),
    );
    expect(clinicAttendedOnlyRes.status).toBe(201);
    const clinicAttendedOnlyId = (
      (await clinicAttendedOnlyRes.json()) as {
        data: { reminder: { id: string } };
      }
    ).data.reminder.id;

    const recordAttendBeforeDispatchRes = await recordAttendancePost(
      authRequest(
        `/api/clinic/reminders/${clinicAttendedOnlyId}/attendance`,
        "POST",
        clinicianDavidToken,
        {},
      ),
      { params: Promise.resolve({ id: clinicAttendedOnlyId }) },
    );
    expect(recordAttendBeforeDispatchRes.status).toBe(201);

    const completedOrAttendedDispatchRes = await dispatchRemindersPost(
      cronRequest("/api/internal/reminders/dispatch", activeCronSecret, {
        nowIso: `${inElevenDays}T09:05:00+03:00`,
      }),
    );
    expect(completedOrAttendedDispatchRes.status).toBe(200);

    const [motherDoneAttempts, clinicAttendedAttempts] = await Promise.all([
      prisma.reminderDeliveryAttempt.count({
        where: { planId: motherDonePlanId },
      }),
      prisma.reminderDeliveryAttempt.count({
        where: { planId: clinicAttendedOnlyId },
      }),
    ]);
    expect(motherDoneAttempts).toBe(0);
    expect(clinicAttendedAttempts).toBe(0);

    // 9. Lifecycle sweep transitions past-date PLANNED reminders to EXPIRED
    const sweepRes = await lifecycleSweepPost(
      cronRequest("/api/internal/lifecycle/sweep", activeCronSecret, {
        nowIso: `${todayIso}T10:00:00+03:00`,
      }),
    );
    expect(sweepRes.status).toBe(200);

    const expiredPlanRow = await prisma.reminderPlan.findUnique({
      where: { id: planPastId },
    });
    expect(expiredPlanRow?.state).toBe(ReminderPlanState.EXPIRED);
  }, 90_000);
});
