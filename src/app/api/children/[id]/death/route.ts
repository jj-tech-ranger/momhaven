import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
  RecordOrigin,
  RecordType,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import {
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function buildRecordDeathSchema(dobIso: string) {
  return z
    .object({
      effectiveDate: z
        .string()
        .trim()
        .refine(
          (value) => parseIsoDateOnly(value) !== null,
          "Enter a valid calendar date (YYYY-MM-DD).",
        ),
    })
    .superRefine((data, ctx) => {
      if (parseIsoDateOnly(data.effectiveDate)) {
        if (isFutureInNairobi(data.effectiveDate)) {
          ctx.addIssue({
            code: "custom",
            path: ["effectiveDate"],
            message: "Effective date cannot be in the future.",
          });
        } else if (data.effectiveDate < dobIso) {
          ctx.addIssue({
            code: "custom",
            path: ["effectiveDate"],
            message:
              "Effective date cannot be before the child's date of birth.",
          });
        }
      }
    });
}

export async function POST(request: Request, context: RouteContext) {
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

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const child = await prisma.childProfile.findFirst({
    where: { id, motherId },
    include: {
      profileEntries: {
        where: { isCurrent: true },
        take: 1,
      },
    },
  });

  if (!child) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (child.currentState === ChildState.DECEASED) {
    return jsonError(
      "CHILD_ALREADY_DECEASED",
      "This child record is already marked as deceased.",
      409,
    );
  }

  const currentProfile = child.profileEntries[0] ?? null;
  const dobIso = currentProfile
    ? formatDateOnly(currentProfile.dateOfBirth)
    : formatDateOnly(child.createdAt);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = buildRecordDeathSchema(dobIso).safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { effectiveDate } = parsed.data;
  const effectiveDateObj = parseIsoDateOnly(effectiveDate);
  if (!effectiveDateObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { effectiveDate: ["Enter a valid calendar date (YYYY-MM-DD)."] },
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      await tx.childLifecycleHistory.updateMany({
        where: { childId: child.id, isCurrent: true },
        data: { isCurrent: false },
      });

      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.CHILD_LIFECYCLE,
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          eventDate: effectiveDateObj,
        },
      });

      await tx.childLifecycleHistory.create({
        data: {
          childId: child.id,
          entryId: recordEntry.id,
          state: ChildState.DECEASED,
          effectiveDate: effectiveDateObj,
          isCurrent: true,
        },
      });

      await tx.childProfile.update({
        where: { id: child.id },
        data: { currentState: ChildState.DECEASED },
      });

      await tx.reminderPlan.updateMany({
        where: {
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          state: ReminderPlanState.PLANNED,
        },
        data: {
          state: ReminderPlanState.CANCELLED,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "CHILD_DEATH_RECORD",
          targetType: "CHILD",
          targetId: child.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        childState: ChildState.DECEASED,
        entryId: recordEntry.id,
        effectiveDate,
      };
    });

    return jsonOk(result);
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "INTERNAL_ERROR",
        "We could not complete your request right now.",
        500,
      );
    }
    throw error;
  }
}
