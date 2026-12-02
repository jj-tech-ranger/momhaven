import {
  DeliveryState,
  NotificationTemplateCode,
  Prisma,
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

function isUniqueConstraintError(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

async function createAttemptIgnoreDuplicate(data: {
  planId: string;
  channel: ReminderChannel;
  idempotencyKey: string;
  deliveryState: DeliveryState;
  attemptNumber: number;
}): Promise<boolean> {
  try {
    await prisma.reminderDeliveryAttempt.create({ data });
    return true;
  } catch (error: unknown) {
    if (isUniqueConstraintError(error)) {
      return false;
    }
    throw error;
  }
}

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
      motherCompletion: null,
      clinicAttendance: null,
    },
    orderBy: { notifyAt: "asc" },
    take: 50,
    include: {
      mother: {
        include: {
          user: { select: { id: true, email: true } },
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
    const hasTerminalOrClaimedEmail = emailAttempts.some(
      (a) =>
        a.deliveryState === DeliveryState.SENT ||
        a.deliveryState === DeliveryState.QUEUED ||
        a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
        a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
    );
    const failedEmailCount = emailAttempts.filter(
      (a) => a.deliveryState === DeliveryState.FAILED,
    ).length;

    if (!hasTerminalOrClaimedEmail && failedEmailCount < 3) {
      if (visitDateIso < todayIso) {
        const key = `${plan.id}:EMAIL:past`;
        if (!existingKeys.has(key)) {
          const inserted = await createAttemptIgnoreDuplicate({
            planId: plan.id,
            channel: ReminderChannel.EMAIL,
            idempotencyKey: key,
            deliveryState: DeliveryState.NOT_SENT_PAST_DATE,
            attemptNumber: 1,
          });
          if (inserted) {
            pastDate += 1;
          }
        }
      } else if (prefs.optedOut || !prefs.emailEnabled) {
        const key = `${plan.id}:EMAIL:optout`;
        if (!existingKeys.has(key)) {
          const inserted = await createAttemptIgnoreDuplicate({
            planId: plan.id,
            channel: ReminderChannel.EMAIL,
            idempotencyKey: key,
            deliveryState: DeliveryState.NOT_SENT_OPT_OUT,
            attemptNumber: 1,
          });
          if (inserted) {
            optedOut += 1;
          }
        }
      } else if (inQuietHours) {
        const key = `${plan.id}:EMAIL:deferred:${todayIso}:${nowHHMM.slice(0, 2)}`;
        if (!existingKeys.has(key)) {
          const inserted = await createAttemptIgnoreDuplicate({
            planId: plan.id,
            channel: ReminderChannel.EMAIL,
            idempotencyKey: key,
            deliveryState: DeliveryState.DEFERRED,
            attemptNumber: 1,
          });
          if (inserted) {
            deferred += 1;
          }
        }
      } else {
        // Claim deterministic QUEUED attempt inside a transaction before sending email
        let claimedAttemptId: string | null = null;
        try {
          claimedAttemptId = await prisma.$transaction(async (tx) => {
            const freshPlan = await tx.reminderPlan.findUnique({
              where: { id: plan.id },
              include: {
                motherCompletion: { select: { id: true } },
                clinicAttendance: { select: { id: true } },
                deliveryAttempts: {
                  where: { channel: ReminderChannel.EMAIL },
                },
              },
            });

            if (
              !freshPlan ||
              freshPlan.state !== ReminderPlanState.PLANNED ||
              freshPlan.motherCompletion !== null ||
              freshPlan.clinicAttendance !== null
            ) {
              return null;
            }

            const alreadyTerminalOrClaimed = freshPlan.deliveryAttempts.some(
              (a) =>
                a.deliveryState === DeliveryState.SENT ||
                a.deliveryState === DeliveryState.QUEUED ||
                a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
                a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
            );
            if (alreadyTerminalOrClaimed) {
              return null;
            }

            const freshFailedCount = freshPlan.deliveryAttempts.filter(
              (a) => a.deliveryState === DeliveryState.FAILED,
            ).length;
            if (freshFailedCount >= 3) {
              return null;
            }

            const nextAttempt = freshFailedCount + 1;
            const key = `${plan.id}:EMAIL:attempt:${nextAttempt}`;
            if (
              freshPlan.deliveryAttempts.some((a) => a.idempotencyKey === key)
            ) {
              return null;
            }

            const claimed = await tx.reminderDeliveryAttempt.create({
              data: {
                planId: plan.id,
                channel: ReminderChannel.EMAIL,
                idempotencyKey: key,
                deliveryState: DeliveryState.QUEUED,
                attemptNumber: nextAttempt,
              },
            });

            return claimed.id;
          });
        } catch (error: unknown) {
          if (!isUniqueConstraintError(error)) {
            throw error;
          }
          claimedAttemptId = null;
        }

        if (claimedAttemptId) {
          const neutralEmail = buildNeutralReminderEmail(visitDateIso);
          try {
            const deliveryResult = await sendNeutralEmail({
              to: plan.mother.user.email,
              subject: neutralEmail.subject,
              text: neutralEmail.text,
            });
            if (deliveryResult.delivered) {
              await prisma.reminderDeliveryAttempt.update({
                where: { id: claimedAttemptId },
                data: { deliveryState: DeliveryState.SENT },
              });
              sent += 1;
            } else {
              await prisma.reminderDeliveryAttempt.update({
                where: { id: claimedAttemptId },
                data: {
                  deliveryState: DeliveryState.FAILED,
                  errorCode: "EMAIL_SEND_FAILED",
                },
              });
              failed += 1;
            }
          } catch {
            await prisma.reminderDeliveryAttempt.update({
              where: { id: claimedAttemptId },
              data: {
                deliveryState: DeliveryState.FAILED,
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
        a.deliveryState === DeliveryState.QUEUED ||
        a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
        a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
    );

    if (!hasTerminalInApp) {
      if (visitDateIso < todayIso) {
        const key = `${plan.id}:IN_APP:past`;
        if (!existingKeys.has(key)) {
          await createAttemptIgnoreDuplicate({
            planId: plan.id,
            channel: ReminderChannel.IN_APP,
            idempotencyKey: key,
            deliveryState: DeliveryState.NOT_SENT_PAST_DATE,
            attemptNumber: 1,
          });
        }
      } else if (prefs.optedOut || !prefs.inAppEnabled) {
        const key = `${plan.id}:IN_APP:optout`;
        if (!existingKeys.has(key)) {
          await createAttemptIgnoreDuplicate({
            planId: plan.id,
            channel: ReminderChannel.IN_APP,
            idempotencyKey: key,
            deliveryState: DeliveryState.NOT_SENT_OPT_OUT,
            attemptNumber: 1,
          });
        }
      } else if (!inQuietHours) {
        const key = `${plan.id}:IN_APP:attempt:1`;
        if (!existingKeys.has(key)) {
          const neutralMessage = buildNeutralReminderEmail(visitDateIso).text;
          try {
            await prisma.$transaction(async (tx) => {
              const freshPlan = await tx.reminderPlan.findUnique({
                where: { id: plan.id },
                include: {
                  motherCompletion: { select: { id: true } },
                  clinicAttendance: { select: { id: true } },
                  deliveryAttempts: {
                    where: { channel: ReminderChannel.IN_APP },
                  },
                },
              });

              if (
                !freshPlan ||
                freshPlan.state !== ReminderPlanState.PLANNED ||
                freshPlan.motherCompletion !== null ||
                freshPlan.clinicAttendance !== null
              ) {
                return;
              }

              const alreadyHandled = freshPlan.deliveryAttempts.some(
                (a) =>
                  a.idempotencyKey === key ||
                  a.deliveryState === DeliveryState.SENT ||
                  a.deliveryState === DeliveryState.QUEUED ||
                  a.deliveryState === DeliveryState.NOT_SENT_OPT_OUT ||
                  a.deliveryState === DeliveryState.NOT_SENT_PAST_DATE,
              );
              if (alreadyHandled) {
                return;
              }

              await tx.reminderDeliveryAttempt.create({
                data: {
                  planId: plan.id,
                  channel: ReminderChannel.IN_APP,
                  idempotencyKey: key,
                  deliveryState: DeliveryState.SENT,
                  attemptNumber: 1,
                },
              });

              await tx.inAppNotification.create({
                data: {
                  userId: plan.mother.user.id,
                  templateCode: NotificationTemplateCode.N_1,
                  clinicName: null,
                  messageText: neutralMessage,
                },
              });
            });
          } catch (error: unknown) {
            if (!isUniqueConstraintError(error)) {
              throw error;
            }
          }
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
