import {
  DeliveryState,
  ReminderChannel,
  ReminderPlanState,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { isValidCronSecret, resolveCronNow } from "@/lib/cron-auth";
import { sendNeutralEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import {
  buildNeutralReminderEmail,
  isWithinQuietHours,
  toNairobiDateIso,
  toNairobiTimeHHMM,
} from "@/lib/reminders";

const DEFAULT_PREFS = {
  inAppEnabled: true,
  emailEnabled: true,
  optedOut: false,
  quietStartTime: "21:00",
  quietEndTime: "07:00",
} as const;

export async function POST(request: Request) {
  if (!isValidCronSecret(request)) {
    return jsonError("UNAUTHORIZED", "Unauthorized.", 401);
  }

  const now = await resolveCronNow(request);

  const todayIso = toNairobiDateIso(now);
  const nowHHMM = toNairobiTimeHHMM(now);

  const duePlans = await prisma.reminderPlan.findMany({
    where: {
      state: ReminderPlanState.PLANNED,
      notifyAt: { lte: now },
    },
    include: {
      mother: {
        include: {
          user: { select: { email: true } },
          reminderPreference: true,
        },
      },
      deliveryAttempts: true,
    },
  });

  let processed = 0;
  let sent = 0;
  let deferred = 0;
  let optedOut = 0;
  let pastDate = 0;
  let failed = 0;

  for (const plan of duePlans) {
    processed += 1;

    const prefs = plan.mother.reminderPreference ?? DEFAULT_PREFS;
    const visitDateIso = toNairobiDateIso(plan.visitScheduledFor);
    const inQuietHours = isWithinQuietHours(
      nowHHMM,
      prefs.quietStartTime,
      prefs.quietEndTime,
    );

    const existingKeys = new Set(
      plan.deliveryAttempts.map((attempt) => attempt.idempotencyKey),
    );

    const emailAttempts = plan.deliveryAttempts.filter(
      (a) => a.channel === ReminderChannel.EMAIL,
    );
    const hasTerminalEmail = emailAttempts.some(
      (a) =>
        a.deliveryState === DeliveryState.SENT ||
        a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
        a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
    );
    const failedEmailCount = emailAttempts.filter(
      (a) => a.deliveryState === DeliveryState.FAILED,
    ).length;

    if (!hasTerminalEmail && failedEmailCount < 3) {
      if (visitDateIso < todayIso) {
        const key = `${plan.id}:EMAIL:past`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.EMAIL,
              idempotencyKey: key,
              deliveryState: DeliveryState.NOT_SENT_PAST_DATE,
              attemptNumber: 1,
            },
          });
          pastDate += 1;
        }
      } else if (prefs.optedOut || !prefs.emailEnabled) {
        const key = `${plan.id}:EMAIL:optout`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.EMAIL,
              idempotencyKey: key,
              deliveryState: DeliveryState.NOT_SENT_OPT_OUT,
              attemptNumber: 1,
            },
          });
          optedOut += 1;
        }
      } else if (inQuietHours) {
        const key = `${plan.id}:EMAIL:deferred:${todayIso}:${nowHHMM.slice(0, 2)}`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.EMAIL,
              idempotencyKey: key,
              deliveryState: DeliveryState.DEFERRED,
              attemptNumber: 1,
            },
          });
          deferred += 1;
        }
      } else {
        const nextAttempt = failedEmailCount + 1;
        const key = `${plan.id}:EMAIL:attempt:${nextAttempt}`;
        if (!existingKeys.has(key)) {
          const neutralEmail = buildNeutralReminderEmail(visitDateIso);
          try {
            await sendNeutralEmail({
              to: plan.mother.user.email,
              subject: neutralEmail.subject,
              text: neutralEmail.text,
            });
            await prisma.reminderDeliveryAttempt.create({
              data: {
                planId: plan.id,
                channel: ReminderChannel.EMAIL,
                idempotencyKey: key,
                deliveryState: DeliveryState.SENT,
                attemptNumber: nextAttempt,
              },
            });
            sent += 1;
          } catch {
            await prisma.reminderDeliveryAttempt.create({
              data: {
                planId: plan.id,
                channel: ReminderChannel.EMAIL,
                idempotencyKey: key,
                deliveryState: DeliveryState.FAILED,
                attemptNumber: nextAttempt,
                errorCode: "EMAIL_SEND_FAILED",
              },
            });
            failed += 1;
          }
        }
      }
    }

    const inAppAttempts = plan.deliveryAttempts.filter(
      (a) => a.channel === ReminderChannel.IN_APP,
    );
    const hasTerminalInApp = inAppAttempts.some(
      (a) =>
        a.deliveryState === DeliveryState.SENT ||
        a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
        a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
    );

    if (!hasTerminalInApp) {
      if (visitDateIso < todayIso) {
        const key = `${plan.id}:IN_APP:past`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.IN_APP,
              idempotencyKey: key,
              deliveryState: DeliveryState.NOT_SENT_PAST_DATE,
              attemptNumber: 1,
            },
          });
        }
      } else if (prefs.optedOut || !prefs.inAppEnabled) {
        const key = `${plan.id}:IN_APP:optout`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.IN_APP,
              idempotencyKey: key,
              deliveryState: DeliveryState.NOT_SENT_OPT_OUT,
              attemptNumber: 1,
            },
          });
        }
      } else if (!inQuietHours) {
        const key = `${plan.id}:IN_APP:attempt:1`;
        if (!existingKeys.has(key)) {
          await prisma.reminderDeliveryAttempt.create({
            data: {
              planId: plan.id,
              channel: ReminderChannel.IN_APP,
              idempotencyKey: key,
              deliveryState: DeliveryState.SENT,
              attemptNumber: 1,
            },
          });
        }
      }
    }
  }

  return jsonOk({
    processed,
    sent,
    deferred,
    optedOut,
    pastDate,
    failed,
  });
}
