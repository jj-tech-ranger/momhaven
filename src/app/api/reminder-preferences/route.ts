import { z } from "zod";
import { AuditOutcome, UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const updatePreferencesSchema = z.object({
  inAppEnabled: z.boolean().optional(),
  emailEnabled: z.boolean().optional(),
  optedOut: z.boolean().optional(),
  quietStartTime: z
    .string()
    .trim()
    .regex(TIME_HH_MM_REGEX, "Enter a valid time in HH:MM format.")
    .optional(),
  quietEndTime: z
    .string()
    .trim()
    .regex(TIME_HH_MM_REGEX, "Enter a valid time in HH:MM format.")
    .optional(),
});

const DEFAULT_PREFERENCES = {
  inAppEnabled: true,
  emailEnabled: true,
  optedOut: false,
  quietStartTime: "21:00",
  quietEndTime: "07:00",
  timezone: "Africa/Nairobi",
} as const;

export async function GET(request: Request) {
  // Strictly MOTHER only — reminder preferences are NEVER visible to clinics
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  let prefs = await prisma.reminderPreference.findUnique({
    where: { motherId },
  });

  if (!prefs) {
    prefs = await prisma.reminderPreference.create({
      data: {
        motherId,
        ...DEFAULT_PREFERENCES,
      },
    });
  }

  return jsonOk({
    preferences: {
      inAppEnabled: prefs.inAppEnabled,
      emailEnabled: prefs.emailEnabled,
      optedOut: prefs.optedOut,
      quietStartTime: prefs.quietStartTime,
      quietEndTime: prefs.quietEndTime,
      timezone: prefs.timezone,
      updatedAt: prefs.updatedAt.toISOString(),
    },
  });
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = updatePreferencesSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const updates = parsed.data;
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const preferences = await runAuditedTransaction(async (tx) => {
      const upserted = await tx.reminderPreference.upsert({
        where: { motherId },
        create: {
          motherId,
          inAppEnabled: updates.inAppEnabled ?? DEFAULT_PREFERENCES.inAppEnabled,
          emailEnabled: updates.emailEnabled ?? DEFAULT_PREFERENCES.emailEnabled,
          optedOut: updates.optedOut ?? DEFAULT_PREFERENCES.optedOut,
          quietStartTime:
            updates.quietStartTime ?? DEFAULT_PREFERENCES.quietStartTime,
          quietEndTime:
            updates.quietEndTime ?? DEFAULT_PREFERENCES.quietEndTime,
          timezone: DEFAULT_PREFERENCES.timezone,
        },
        update: {
          ...(updates.inAppEnabled !== undefined
            ? { inAppEnabled: updates.inAppEnabled }
            : {}),
          ...(updates.emailEnabled !== undefined
            ? { emailEnabled: updates.emailEnabled }
            : {}),
          ...(updates.optedOut !== undefined
            ? { optedOut: updates.optedOut }
            : {}),
          ...(updates.quietStartTime !== undefined
            ? { quietStartTime: updates.quietStartTime }
            : {}),
          ...(updates.quietEndTime !== undefined
            ? { quietEndTime: updates.quietEndTime }
            : {}),
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "REMINDER_PREFERENCES_UPDATE",
          targetType: "REMINDER_PREFERENCE",
          targetId: motherId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        inAppEnabled: upserted.inAppEnabled,
        emailEnabled: upserted.emailEnabled,
        optedOut: upserted.optedOut,
        quietStartTime: upserted.quietStartTime,
        quietEndTime: upserted.quietEndTime,
        timezone: upserted.timezone,
        updatedAt: upserted.updatedAt.toISOString(),
      };
    });

    return jsonOk({ preferences });
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "Nothing was saved. Please try again.",
        500,
      );
    }
    throw error;
  }
}
