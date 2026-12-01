import { timingSafeEqual } from "node:crypto";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
  ReminderPlanState,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { runAuditedTransaction, writeAuditEvent } from "@/lib/audit";
import {
  computeSixthBirthdayIso,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import { systemClock } from "@/lib/clock";
import { formatDateOnly, parseIsoDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { toNairobiDateIso } from "@/lib/reminders";

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

function isValidCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim() ?? "";
  const provided = request.headers.get("x-cron-secret")?.trim() ?? "";
  if (expected.length === 0 || provided.length === 0) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

export async function POST(request: Request) {
  if (!isValidCronSecret(request)) {
    return jsonError("UNAUTHORIZED", "Unauthorized.", 401);
  }

  let now = systemClock.now();
  if (process.env.SYNTHETIC_MODE === "true") {
    const rawText = await request.text();
    if (rawText.trim().length > 0) {
      try {
        const parsed = JSON.parse(rawText) as { nowIso?: unknown };
        if (
          typeof parsed.nowIso === "string" &&
          !Number.isNaN(Date.parse(parsed.nowIso))
        ) {
          now = new Date(parsed.nowIso);
        }
      } catch {
        // Ignore malformed optional override body
      }
    }
  }

  const todayIso = toNairobiDateIso(now);
  const todayUtcMidnight = parseIsoDateOnly(todayIso);
  if (!todayUtcMidnight) {
    return jsonError("INTERNAL_ERROR", "Unable to resolve current date.", 500);
  }

  // 1. Transition ACTIVE children on or after their 6th birthday to TRACKING_ENDED
  const activeChildren = await prisma.childProfile.findMany({
    where: { currentState: ChildState.ACTIVE },
    include: {
      profileEntries: { where: { isCurrent: true }, take: 1 },
    },
  });

  let childrenTransitioned = 0;
  let remindersCancelled = 0;

  for (const child of activeChildren) {
    const currentEntry = child.profileEntries[0];
    if (!currentEntry) {
      continue;
    }

    const dobIso = formatDateOnly(currentEntry.dateOfBirth);
    if (!isOnOrAfterSixthBirthday(todayIso, dobIso)) {
      continue;
    }

    const sixthBirthdayIso = computeSixthBirthdayIso(dobIso);
    const sixthBirthdayDate = parseIsoDateOnly(sixthBirthdayIso);
    if (!sixthBirthdayDate) {
      continue;
    }

    const cancelledCount = await runAuditedTransaction(async (tx) => {
      await tx.childProfile.update({
        where: { id: child.id },
        data: { currentState: ChildState.TRACKING_ENDED },
      });

      await tx.childLifecycleHistory.updateMany({
        where: { childId: child.id, isCurrent: true },
        data: { isCurrent: false },
      });

      await tx.childLifecycleHistory.create({
        data: {
          childId: child.id,
          state: ChildState.TRACKING_ENDED,
          effectiveDate: sixthBirthdayDate,
          isCurrent: true,
        },
      });

      const cancelled = await tx.reminderPlan.updateMany({
        where: {
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          state: ReminderPlanState.PLANNED,
        },
        data: { state: ReminderPlanState.CANCELLED },
      });

      await writeAuditEvent(tx, {
        actionType: "CHILD_LIFECYCLE_SIXTH_BIRTHDAY_SWEEP",
        targetType: "CHILD",
        targetId: child.id,
        outcome: AuditOutcome.SUCCESS,
      });

      return cancelled.count;
    });

    childrenTransitioned += 1;
    remindersCancelled += cancelledCount;
  }

  // 2. Expire PLANNED reminders whose scheduled Nairobi calendar date is before todayIso
  //    00:00:00 Africa/Nairobi (UTC+3) === UTC midnight minus 3 hours
  const nairobiTodayStartUtc = new Date(
    todayUtcMidnight.getTime() - THREE_HOURS_MS,
  );
  const expiredResult = await prisma.reminderPlan.updateMany({
    where: {
      state: ReminderPlanState.PLANNED,
      visitScheduledFor: { lt: nairobiTodayStartUtc },
    },
    data: { state: ReminderPlanState.EXPIRED },
  });

  return jsonOk({
    childrenTransitioned,
    remindersCancelled,
    remindersExpired: expiredResult.count,
  });
}
