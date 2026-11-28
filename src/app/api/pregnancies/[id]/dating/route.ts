import { z } from "zod";
import {
  AuditOutcome,
  GrantTargetType,
  PregnancyState,
  RecordOrigin,
  RecordType,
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
  computeEstimateFromDatingEntries,
  deriveVerificationStatus,
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const optionalDateField = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const correctDatingSchema = z
  .object({
    lmpDate: optionalDateField,
    eddDate: optionalDateField,
    correctionReason: z
      .string()
      .trim()
      .min(1, "Enter a reason for this update.")
      .max(500, "Correction reason must be 500 characters or fewer."),
  })
  .superRefine((data, ctx) => {
    if (!data.lmpDate && !data.eddDate) {
      ctx.addIssue({
        code: "custom",
        path: ["lmpDate"],
        message: "Provide a last menstrual period date or an expected due date.",
      });
      return;
    }

    if (data.lmpDate) {
      if (!parseIsoDateOnly(data.lmpDate)) {
        ctx.addIssue({
          code: "custom",
          path: ["lmpDate"],
          message: "Enter a valid calendar date (YYYY-MM-DD).",
        });
      } else if (isFutureInNairobi(data.lmpDate)) {
        ctx.addIssue({
          code: "custom",
          path: ["lmpDate"],
          message: "Last menstrual period date cannot be in the future.",
        });
      }
    }

    if (data.eddDate && !parseIsoDateOnly(data.eddDate)) {
      ctx.addIssue({
        code: "custom",
        path: ["eddDate"],
        message: "Enter a valid calendar date (YYYY-MM-DD).",
      });
    }
  });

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

  const pregnancy = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: { id: true, currentState: true },
  });

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (pregnancy.currentState !== PregnancyState.ACTIVE) {
    return jsonError(
      "PREGNANCY_NOT_ACTIVE",
      "Dating details can only be updated on an active pregnancy.",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = correctDatingSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { lmpDate, eddDate, correctionReason } = parsed.data;
  const lmpDateObj = lmpDate ? parseIsoDateOnly(lmpDate) : null;
  const eddDateObj = eddDate ? parseIsoDateOnly(eddDate) : null;
  const eventDateObj = lmpDateObj ?? eddDateObj;

  if (!eventDateObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { lmpDate: ["Provide a valid date."] },
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const previousMotherDating = await tx.pregnancyDatingEntry.findFirst({
        where: {
          pregnancyId: pregnancy.id,
          isCurrent: true,
          entry: {
            origin: RecordOrigin.MOTHER_REPORTED,
          },
        },
        include: {
          entry: { select: { id: true } },
        },
      });

      if (previousMotherDating) {
        await tx.pregnancyDatingEntry.update({
          where: { id: previousMotherDating.id },
          data: { isCurrent: false },
        });
      }

      const newRecordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.PREGNANCY_DATING,
          targetType: GrantTargetType.PREGNANCY,
          targetId: pregnancy.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          predecessorEntryId: previousMotherDating
            ? previousMotherDating.entryId
            : null,
          correctionReason: previousMotherDating ? correctionReason : null,
          eventDate: eventDateObj,
        },
      });

      const newDatingEntry = await tx.pregnancyDatingEntry.create({
        data: {
          entryId: newRecordEntry.id,
          pregnancyId: pregnancy.id,
          lmpDate: lmpDateObj,
          eddDate: eddDateObj,
          isCurrent: true,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "PREGNANCY_DATING_CORRECT",
          targetType: "PREGNANCY",
          targetId: pregnancy.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      const currentDatingEntries = await tx.pregnancyDatingEntry.findMany({
        where: {
          pregnancyId: pregnancy.id,
          isCurrent: true,
        },
        include: {
          entry: {
            include: {
              creatingClinic: { select: { name: true } },
            },
          },
        },
      });

      return { newRecordEntry, newDatingEntry, currentDatingEntries };
    });

    const gestationalEstimate = computeEstimateFromDatingEntries(
      pregnancy.currentState,
      result.currentDatingEntries,
    );

    return jsonOk(
      {
        datingEntry: {
          id: result.newDatingEntry.id,
          entryId: result.newDatingEntry.entryId,
          pregnancyId: result.newDatingEntry.pregnancyId,
          lmpDate: result.newDatingEntry.lmpDate
            ? formatDateOnly(result.newDatingEntry.lmpDate)
            : null,
          eddDate: result.newDatingEntry.eddDate
            ? formatDateOnly(result.newDatingEntry.eddDate)
            : null,
          isCurrent: result.newDatingEntry.isCurrent,
          origin: result.newRecordEntry.origin,
          predecessorEntryId: result.newRecordEntry.predecessorEntryId,
          correctionReason: result.newRecordEntry.correctionReason,
          verificationStatus: deriveVerificationStatus(
            result.newRecordEntry.origin,
            false,
          ),
          entryTimestamp: result.newRecordEntry.entryTimestamp.toISOString(),
        },
        gestationalEstimate,
      },
      { status: 201 },
    );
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
