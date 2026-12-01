import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
  ImmunizationAntigen,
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
  computeEffectiveChildState,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import {
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ entryId: string }>;
}

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const ANTIGEN_MAP: Record<
  | "BCG"
  | "ORAL_POLIO"
  | "IPV"
  | "PENTAVALENT"
  | "PCV"
  | "ROTAVIRUS"
  | "MEASLES_RUBELLA"
  | "TYPHOID_CONJUGATE",
  ImmunizationAntigen
> = {
  BCG: ImmunizationAntigen.BCG,
  ORAL_POLIO: ImmunizationAntigen.ORAL_POLIO,
  IPV: ImmunizationAntigen.IPV,
  PENTAVALENT: ImmunizationAntigen.PENTAVALENT,
  PCV: ImmunizationAntigen.PCV,
  ROTAVIRUS: ImmunizationAntigen.ROTAVIRUS,
  MEASLES_RUBELLA: ImmunizationAntigen.MEASLES_RUBELLA,
  TYPHOID_CONJUGATE: ImmunizationAntigen.TYPHOID_CONJUGATE,
};

const outerSchema = z.object({
  correctionReason: z
    .string()
    .trim()
    .min(1, "Enter a reason for this correction.")
    .max(500, "Correction reason must be 500 characters or fewer."),
  payload: z.unknown(),
});

const immunizationPayloadSchema = z.object({
  antigen: z.enum([
    "BCG",
    "ORAL_POLIO",
    "IPV",
    "PENTAVALENT",
    "PCV",
    "ROTAVIRUS",
    "MEASLES_RUBELLA",
    "TYPHOID_CONJUGATE",
  ]),
  doseLabel: z.string().trim().min(1).max(80),
  dateGiven: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    ),
  nextVisitDate: optionalDateString,
});

const growthPayloadSchema = z.object({
  measuredDate: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    ),
  weightKg: z.number().gt(0).max(60).optional().nullable(),
  lengthHeightCm: z.number().gt(0).max(160).optional().nullable(),
});

const lifecyclePayloadSchema = z.object({
  state: z.enum(["ACTIVE", "DECEASED"]),
  effectiveDate: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    )
    .refine(
      (value) => !isFutureInNairobi(value),
      "Effective date cannot be in the future.",
    ),
});

class MotherCorrectionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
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

  const { entryId } = await context.params;
  if (!isValidUuid(entryId)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const target = await prisma.recordEntry.findUnique({
    where: { id: entryId },
    include: {
      successorEntry: { select: { id: true } },
      immunizationAdministration: true,
      growthMeasurement: true,
      childLifecycleHistory: true,
    },
  });

  if (!target || target.targetType !== GrantTargetType.CHILD) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const child = await prisma.childProfile.findFirst({
    where: { id: target.targetId, motherId },
    include: {
      profileEntries: { where: { isCurrent: true }, take: 1 },
    },
  });

  if (!child) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (target.origin !== RecordOrigin.MOTHER_REPORTED) {
    return jsonError(
      "FORBIDDEN_CLINIC_ENTRY",
      "Clinic-recorded entries can only be updated through a correction request.",
      403,
    );
  }

  if (target.successorEntry !== null) {
    return jsonError(
      "ALREADY_CORRECTED",
      "Only the latest version of an entry can be corrected.",
      409,
    );
  }

  if (
    target.recordType !== RecordType.IMMUNIZATION &&
    target.recordType !== RecordType.GROWTH_MEASUREMENT &&
    target.recordType !== RecordType.CHILD_LIFECYCLE
  ) {
    return jsonError(
      "UNSUPPORTED_RECORD_TYPE",
      "This entry type cannot be corrected here.",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const outer = outerSchema.safeParse(body);
  if (!outer.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(outer.error),
    );
  }

  const { correctionReason, payload } = outer.data;
  const dobIso = child.profileEntries[0]
    ? formatDateOnly(child.profileEntries[0].dateOfBirth)
    : formatDateOnly(child.createdAt);
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      let newEntryId = "";

      if (target.recordType === RecordType.IMMUNIZATION) {
        if (!target.immunizationAdministration) {
          throw new MotherCorrectionError(
            "NOT_FOUND",
            "Immunization entry not found.",
            404,
          );
        }
        const parsed = immunizationPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const dateGivenObj = parseIsoDateOnly(d.dateGiven);
        if (
          !dateGivenObj ||
          d.dateGiven < dobIso ||
          isOnOrAfterSixthBirthday(d.dateGiven, dobIso) ||
          isFutureInNairobi(d.dateGiven)
        ) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Enter a valid immunization date between the child's birth and 6th birthday.",
            400,
            {
              dateGiven: [
                "Enter a valid date between the child's birth and 6th birthday.",
              ],
            },
          );
        }
        const nextVisitObj = d.nextVisitDate
          ? parseIsoDateOnly(d.nextVisitDate)
          : null;
        if (d.nextVisitDate && (!nextVisitObj || d.nextVisitDate < d.dateGiven)) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Next visit date cannot be before the date given.",
            400,
            {
              nextVisitDate: [
                "Next visit date cannot be before the date given.",
              ],
            },
          );
        }

        if (target.immunizationAdministration.isCurrent) {
          await tx.immunizationAdministration.update({
            where: { id: target.immunizationAdministration.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.IMMUNIZATION,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.MOTHER_REPORTED,
            authorUserId: auth.user.userId,
            creatingClinicId: null,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: dateGivenObj,
          },
        });

        await tx.immunizationAdministration.create({
          data: {
            entryId: newEntry.id,
            childId: child.id,
            antigen: ANTIGEN_MAP[d.antigen],
            doseLabel: d.doseLabel,
            dateGiven: dateGivenObj,
            nextVisitDate: nextVisitObj,
            isCurrent: true,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.GROWTH_MEASUREMENT) {
        if (!target.growthMeasurement) {
          throw new MotherCorrectionError(
            "NOT_FOUND",
            "Growth measurement entry not found.",
            404,
          );
        }
        const parsed = growthPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        if (
          (d.weightKg === null || d.weightKg === undefined) &&
          (d.lengthHeightCm === null || d.lengthHeightCm === undefined)
        ) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Enter weight, length/height, or both.",
            400,
            { weightKg: ["Enter weight, length/height, or both."] },
          );
        }
        const measuredDateObj = parseIsoDateOnly(d.measuredDate);
        if (
          !measuredDateObj ||
          d.measuredDate < dobIso ||
          isOnOrAfterSixthBirthday(d.measuredDate, dobIso) ||
          isFutureInNairobi(d.measuredDate)
        ) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Enter a valid measurement date between the child's birth and 6th birthday.",
            400,
            {
              measuredDate: [
                "Enter a valid date between the child's birth and 6th birthday.",
              ],
            },
          );
        }

        if (target.growthMeasurement.isCurrent) {
          await tx.growthMeasurement.update({
            where: { id: target.growthMeasurement.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.GROWTH_MEASUREMENT,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.MOTHER_REPORTED,
            authorUserId: auth.user.userId,
            creatingClinicId: null,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: measuredDateObj,
          },
        });

        await tx.growthMeasurement.create({
          data: {
            entryId: newEntry.id,
            childId: child.id,
            measuredDate: measuredDateObj,
            weightKg: d.weightKg ?? null,
            lengthHeightCm: d.lengthHeightCm ?? null,
            isCurrent: true,
          },
        });
        newEntryId = newEntry.id;
      } else {
        // CHILD_LIFECYCLE (e.g. correcting date or reversing DECEASED -> ACTIVE)
        if (!target.childLifecycleHistory) {
          throw new MotherCorrectionError(
            "NOT_FOUND",
            "Child lifecycle entry not found.",
            404,
          );
        }
        const parsed = lifecyclePayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const effectiveDateObj = parseIsoDateOnly(d.effectiveDate);
        if (!effectiveDateObj || d.effectiveDate < dobIso) {
          throw new MotherCorrectionError(
            "VALIDATION_ERROR",
            "Effective date cannot be before the child's date of birth.",
            400,
            {
              effectiveDate: [
                "Effective date cannot be before the child's date of birth.",
              ],
            },
          );
        }

        await tx.childLifecycleHistory.updateMany({
          where: { childId: child.id, isCurrent: true },
          data: { isCurrent: false },
        });

        // Respect 6th-birthday boundary when reversing back to ACTIVE
        const nextState =
          d.state === "DECEASED"
            ? ChildState.DECEASED
            : computeEffectiveChildState(ChildState.ACTIVE, dobIso);

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CHILD_LIFECYCLE,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.MOTHER_REPORTED,
            authorUserId: auth.user.userId,
            creatingClinicId: null,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: effectiveDateObj,
          },
        });

        await tx.childLifecycleHistory.create({
          data: {
            childId: child.id,
            entryId: newEntry.id,
            state: nextState,
            effectiveDate: effectiveDateObj,
            isCurrent: true,
          },
        });

        await tx.childProfile.update({
          where: { id: child.id },
          data: { currentState: nextState },
        });

        // If marking DECEASED, cancel PLANNED child reminders.
        // CRITICAL: NEVER restore previously cancelled reminders when reversing DECEASED -> ACTIVE.
        if (nextState === ChildState.DECEASED) {
          await tx.reminderPlan.updateMany({
            where: {
              targetType: GrantTargetType.CHILD,
              targetId: child.id,
              state: ReminderPlanState.PLANNED,
            },
            data: { state: ReminderPlanState.CANCELLED },
          });
        }

        newEntryId = newEntry.id;
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "MOTHER_ENTRY_CORRECT",
          targetType: target.recordType,
          targetId: newEntryId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        entryId: newEntryId,
        predecessorEntryId: target.id,
        recordType: target.recordType,
        verificationStatus: "NOT_APPLICABLE" as const,
      };
    });

    return jsonOk(result, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof MotherCorrectionError) {
      return jsonError(
        error.code,
        error.message,
        error.status,
        error.fieldErrors,
      );
    }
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
