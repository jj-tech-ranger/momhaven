import { z } from "zod";
import {
  AuditOutcome,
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
import { todayInNairobi } from "@/lib/clock";
import {
  deriveVerificationStatus,
  parseIsoDateOnly,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

const obstetricSchema = z.object({
  gravida: z
    .number()
    .int("Gravida must be a whole number.")
    .min(0, "Gravida cannot be negative.")
    .max(30, "Gravida must be 30 or less."),
  parity: z
    .number()
    .int("Parity must be a whole number.")
    .min(0, "Parity cannot be negative.")
    .max(30, "Parity must be 30 or less."),
  correctionReason: z
    .string()
    .trim()
    .max(500, "Reason must be 500 characters or fewer.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const rows = await prisma.maternalObstetricEntry.findMany({
    where: { motherId },
    orderBy: { entry: { entryTimestamp: "desc" } },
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

  const history = rows.map((row) => ({
    id: row.id,
    entryId: row.entryId,
    gravida: row.gravida,
    parity: row.parity,
    isCurrent: row.isCurrent,
    origin: row.entry.origin,
    authorName: resolveAuthorName(row.entry.authorUser),
    clinicName: row.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      row.entry.origin,
      row.entry.verificationEvent !== null,
    ),
    predecessorEntryId: row.entry.predecessorEntryId,
    correctionReason: row.entry.correctionReason,
    entryTimestamp: row.entry.entryTimestamp.toISOString(),
  }));

  const current = history.find((item) => item.isCurrent) ?? null;

  return jsonOk({ current, history });
}

export async function POST(request: Request) {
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

  const parsed = obstetricSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { gravida, parity, correctionReason } = parsed.data;

  const existingCurrent = await prisma.maternalObstetricEntry.findFirst({
    where: { motherId, isCurrent: true },
    select: { id: true, entryId: true },
  });

  if (existingCurrent && !correctionReason) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please enter a reason for updating your obstetric summary.",
      400,
      {
        correctionReason: [
          "Enter a reason for updating your gravida and parity.",
        ],
      },
    );
  }

  const eventDate = parseIsoDateOnly(todayInNairobi());
  if (!eventDate) {
    return jsonError("INTERNAL_ERROR", "Unable to resolve current date.", 500);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const entry = await runAuditedTransaction(async (tx) => {
      if (existingCurrent) {
        await tx.maternalObstetricEntry.update({
          where: { id: existingCurrent.id },
          data: { isCurrent: false },
        });
      }

      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.MATERNAL_OBSTETRIC,
          targetType: GrantTargetType.PREGNANCY,
          targetId: motherId,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          predecessorEntryId: existingCurrent?.entryId ?? null,
          correctionReason: existingCurrent ? correctionReason : null,
          eventDate,
        },
      });

      const created = await tx.maternalObstetricEntry.create({
        data: {
          entryId: recordEntry.id,
          motherId,
          gravida,
          parity,
          isCurrent: true,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "MOTHER_OBSTETRIC_RECORD",
          targetType: "MOTHER",
          targetId: motherId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        entryId: created.entryId,
        gravida: created.gravida,
        parity: created.parity,
        isCurrent: created.isCurrent,
        origin: recordEntry.origin,
        verificationStatus: deriveVerificationStatus(recordEntry.origin, false),
        predecessorEntryId: recordEntry.predecessorEntryId,
        correctionReason: recordEntry.correctionReason,
        entryTimestamp: recordEntry.entryTimestamp.toISOString(),
      };
    });

    return jsonOk({ entry }, { status: 201 });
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
