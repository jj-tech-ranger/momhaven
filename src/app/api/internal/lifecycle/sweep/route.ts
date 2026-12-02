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
import { isValidCronSecret, resolveCronNow } from "@/lib/cron-auth";
import { formatDateOnly, parseIsoDateOnly } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { toNairobiDateIso } from "@/lib/reminders";

const THREE_HOURS_MS = 3 * 60 * 60 * 1000;

export async function POST(request: Request) {
  if (!isValidCronSecret(request)) {
    return jsonError("UNAUTHORIZED", "Unauthorized.", 401);
  }

  const now = await resolveCronNow(request);

  const todayIso = toNairobiDateIso(now);
  const todayUtcMidnight = parseIsoDateOnly(todayIso);
  if (!todayUtcMidnight) {
    return jsonError("INTERNAL_ERROR", "Unable to resolve current date.", 500);
  }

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
      const updated = await tx.childProfile.updateMany({
        where: { id: child.id, currentState: ChildState.ACTIVE },
        data: { currentState: ChildState.TRACKING_ENDED },
      });

      if (updated.count !== 1) {
        return null;
      }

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

    if (cancelledCount !== null) {
      childrenTransitioned += 1;
      remindersCancelled += cancelledCount;
    }
  }

  // 00:00:00 Africa/Nairobi (UTC+3) === UTC midnight minus 3 hours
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
