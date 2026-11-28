import { z } from "zod";
import {
  AuditOutcome,
  ChildState,
  GrantTargetType,
  ImmunizationAntigen,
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

function buildCreateImmunizationSchema(dobIso: string) {
  return z
    .object({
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
      doseLabel: z
        .string()
        .trim()
        .min(1, "Enter the dose label.")
        .max(80, "Dose label must be 80 characters or fewer."),
      dateGiven: z
        .string()
        .trim()
        .refine(
          (value) => parseIsoDateOnly(value) !== null,
          "Enter a valid calendar date (YYYY-MM-DD).",
        ),
      nextVisitDate: z
        .string()
        .trim()
        .optional()
        .nullable()
        .transform((value) => (value && value.length > 0 ? value : null)),
    })
    .superRefine((data, ctx) => {
      if (parseIsoDateOnly(data.dateGiven)) {
        if (data.dateGiven < dobIso) {
          ctx.addIssue({
            code: "custom",
            path: ["dateGiven"],
            message: "Date given cannot be before the child's date of birth.",
          });
        } else if (isOnOrAfterSixthBirthday(data.dateGiven, dobIso)) {
          ctx.addIssue({
            code: "custom",
            path: ["dateGiven"],
            message:
              "Immunizations dated on or after the child's 6th birthday cannot be recorded.",
          });
        } else if (isFutureInNairobi(data.dateGiven)) {
          ctx.addIssue({
            code: "custom",
            path: ["dateGiven"],
            message: "Date given cannot be in the future.",
          });
        }
      }

      if (data.nextVisitDate !== null) {
        if (!parseIsoDateOnly(data.nextVisitDate)) {
          ctx.addIssue({
            code: "custom",
            path: ["nextVisitDate"],
            message: "Enter a valid calendar date (YYYY-MM-DD).",
          });
        } else if (
          parseIsoDateOnly(data.dateGiven) &&
          data.nextVisitDate < data.dateGiven
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["nextVisitDate"],
            message: "Next visit date cannot be before the date given.",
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
    select: { id: true },
  });

  if (!child) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const rows = await prisma.immunizationAdministration.findMany({
    where: { childId: child.id },
    orderBy: [{ dateGiven: "asc" }, { entry: { entryTimestamp: "asc" } }],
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

  const immunizations = rows.map((imm) => ({
    id: imm.id,
    entryId: imm.entryId,
    antigen: imm.antigen,
    doseLabel: imm.doseLabel,
    dateGiven: formatDateOnly(imm.dateGiven),
    nextVisitDate: imm.nextVisitDate ? formatDateOnly(imm.nextVisitDate) : null,
    isCurrent: imm.isCurrent,
    origin: imm.entry.origin,
    authorName: resolveAuthorName(imm.entry.authorUser),
    clinicName: imm.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      imm.entry.origin,
      imm.entry.verificationEvent !== null,
    ),
    verifiedBy: imm.entry.verificationEvent?.verifierStaff.fullName ?? null,
    predecessorEntryId: imm.entry.predecessorEntryId,
    correctionReason: imm.entry.correctionReason,
    entryTimestamp: imm.entry.entryTimestamp.toISOString(),
  }));

  return jsonOk({ immunizations });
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
      "New immunization entries cannot be added for this child record.",
      409,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = buildCreateImmunizationSchema(dobIso).safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { antigen, doseLabel, dateGiven, nextVisitDate } = parsed.data;
  const dateGivenObj = parseIsoDateOnly(dateGiven);
  if (!dateGivenObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { dateGiven: ["Enter a valid calendar date (YYYY-MM-DD)."] },
    );
  }
  const nextVisitDateObj = nextVisitDate
    ? parseIsoDateOnly(nextVisitDate)
    : null;
  const antigenEnum = ANTIGEN_MAP[antigen];
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const immunization = await runAuditedTransaction(async (tx) => {
      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.IMMUNIZATION,
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          eventDate: dateGivenObj,
        },
      });

      const created = await tx.immunizationAdministration.create({
        data: {
          entryId: recordEntry.id,
          childId: child.id,
          antigen: antigenEnum,
          doseLabel,
          dateGiven: dateGivenObj,
          nextVisitDate: nextVisitDateObj,
          isCurrent: true,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "IMMUNIZATION_CREATE",
          targetType: "IMMUNIZATION",
          targetId: recordEntry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        entryId: created.entryId,
        antigen: created.antigen,
        doseLabel: created.doseLabel,
        dateGiven: formatDateOnly(created.dateGiven),
        nextVisitDate: created.nextVisitDate
          ? formatDateOnly(created.nextVisitDate)
          : null,
        isCurrent: created.isCurrent,
        origin: recordEntry.origin,
        verificationStatus: deriveVerificationStatus(recordEntry.origin, false),
        entryTimestamp: recordEntry.entryTimestamp.toISOString(),
      };
    });

    return jsonOk({ immunization }, { status: 201 });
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
