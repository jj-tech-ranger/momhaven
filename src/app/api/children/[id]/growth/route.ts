import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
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
  computeEffectiveChildState,
  computeElapsedAge,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import {
  deriveVerificationStatus,
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function buildCreateGrowthSchema(dobIso: string) {
  return z
    .object({
      measuredDate: z
        .string()
        .trim()
        .refine(
          (value) => parseIsoDateOnly(value) !== null,
          "Enter a valid calendar date (YYYY-MM-DD).",
        ),
      weightKg: z
        .number()
        .gt(0, "Weight must be greater than 0 kg.")
        .max(60, "Weight must be 60 kg or less.")
        .optional()
        .nullable(),
      lengthHeightCm: z
        .number()
        .gt(0, "Length or height must be greater than 0 cm.")
        .max(160, "Length or height must be 160 cm or less.")
        .optional()
        .nullable(),
    })
    .superRefine((data, ctx) => {
      const hasWeight =
        data.weightKg !== null && data.weightKg !== undefined;
      const hasLength =
        data.lengthHeightCm !== null && data.lengthHeightCm !== undefined;

      if (!hasWeight && !hasLength) {
        ctx.addIssue({
          code: "custom",
          path: ["weightKg"],
          message: "Enter weight, length/height, or both.",
        });
      }

      if (parseIsoDateOnly(data.measuredDate)) {
        if (data.measuredDate < dobIso) {
          ctx.addIssue({
            code: "custom",
            path: ["measuredDate"],
            message:
              "Measurement date cannot be before the child's date of birth.",
          });
        } else if (isOnOrAfterSixthBirthday(data.measuredDate, dobIso)) {
          ctx.addIssue({
            code: "custom",
            path: ["measuredDate"],
            message:
              "Growth measurements dated on or after the child's 6th birthday cannot be recorded.",
          });
        } else if (isFutureInNairobi(data.measuredDate)) {
          ctx.addIssue({
            code: "custom",
            path: ["measuredDate"],
            message: "Measurement date cannot be in the future.",
          });
        }
      }
    });
}

export async function GET(request: Request, context: RouteContext) {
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

  const currentProfile = child.profileEntries[0] ?? null;
  const dobIso = currentProfile
    ? formatDateOnly(currentProfile.dateOfBirth)
    : formatDateOnly(child.createdAt);

  const rows = await prisma.growthMeasurement.findMany({
    where: { childId: child.id },
    orderBy: [{ measuredDate: "asc" }, { entry: { entryTimestamp: "asc" } }],
    include: {
      entry: {
        include: {
          authorUser: {
            select: {
              email: true,
              mother: { select: { fullName: true } },
              clinicStaffIdentity: { select: { fullName: true } },
              clinicFacility: { select: { name: true } },
            },
          },
          creatingClinic: { select: { name: true } },
          verificationEvent: {
            include: { verifierStaff: { select: { fullName: true } } },
          },
        },
      },
    },
  });

  const measurements = rows.map((m) => {
    const measuredIso = formatDateOnly(m.measuredDate);
    const ageAtMeasurement = computeElapsedAge(dobIso, measuredIso);

    return {
      id: m.id,
      entryId: m.entryId,
      measuredDate: measuredIso,
      completedMonthsAtMeasurement: ageAtMeasurement.totalCompletedMonths,
      elapsedAgeLabel: ageAtMeasurement.label,
      weightKg: m.weightKg !== null ? Number(m.weightKg) : null,
      lengthHeightCm:
        m.lengthHeightCm !== null ? Number(m.lengthHeightCm) : null,
      isCurrent: m.isCurrent,
      origin: m.entry.origin,
      authorName: resolveAuthorName(m.entry.authorUser),
      clinicName: m.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        m.entry.origin,
        m.entry.verificationEvent !== null,
      ),
      verifiedBy: m.entry.verificationEvent?.verifierStaff.fullName ?? null,
      predecessorEntryId: m.entry.predecessorEntryId,
      correctionReason: m.entry.correctionReason,
      entryTimestamp: m.entry.entryTimestamp.toISOString(),
    };
  });

  return jsonOk({ measurements });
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

  const currentProfile = child.profileEntries[0] ?? null;
  const dobIso = currentProfile
    ? formatDateOnly(currentProfile.dateOfBirth)
    : formatDateOnly(child.createdAt);

  const effectiveState = computeEffectiveChildState(child.currentState, dobIso);
  if (effectiveState !== ChildState.ACTIVE) {
    return jsonError(
      "CHILD_NOT_ACTIVE",
      "New growth measurements cannot be added for this child record.",
      409,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = buildCreateGrowthSchema(dobIso).safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { measuredDate, weightKg, lengthHeightCm } = parsed.data;
  const measuredDateObj = parseIsoDateOnly(measuredDate);
  if (!measuredDateObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { measuredDate: ["Enter a valid calendar date (YYYY-MM-DD)."] },
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const measurement = await runAuditedTransaction(async (tx) => {
      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.GROWTH_MEASUREMENT,
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          eventDate: measuredDateObj,
        },
      });

      const created = await tx.growthMeasurement.create({
        data: {
          entryId: recordEntry.id,
          childId: child.id,
          measuredDate: measuredDateObj,
          weightKg: weightKg ?? null,
          lengthHeightCm: lengthHeightCm ?? null,
          isCurrent: true,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "GROWTH_MEASUREMENT_CREATE",
          targetType: "GROWTH_MEASUREMENT",
          targetId: recordEntry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      const ageAtMeasurement = computeElapsedAge(dobIso, measuredDate);

      return {
        id: created.id,
        entryId: created.entryId,
        measuredDate: formatDateOnly(created.measuredDate),
        completedMonthsAtMeasurement: ageAtMeasurement.totalCompletedMonths,
        elapsedAgeLabel: ageAtMeasurement.label,
        weightKg: created.weightKg !== null ? Number(created.weightKg) : null,
        lengthHeightCm:
          created.lengthHeightCm !== null
            ? Number(created.lengthHeightCm)
            : null,
        isCurrent: created.isCurrent,
        origin: recordEntry.origin,
        verificationStatus: deriveVerificationStatus(recordEntry.origin, false),
        entryTimestamp: recordEntry.entryTimestamp.toISOString(),
      };
    });

    return jsonOk({ measurement }, { status: 201 });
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
