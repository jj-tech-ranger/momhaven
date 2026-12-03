import { z } from "zod";
import {
  AuditOutcome,
  CorrectionRequestState,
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
import { prisma } from "@/lib/prisma";

const createCorrectionRequestSchema = z.object({
  targetEntryId: z.string().uuid("Invalid entry ID."),
  note: z
    .string()
    .trim()
    .min(1, "Enter a note describing what should be reviewed.")
    .max(500, "Note must be 500 characters or fewer."),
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

  const rows = await prisma.correctionRequest.findMany({
    where: {
      motherId,
      targetEntry: {
        recordType: { not: RecordType.CONFIDENTIAL_IPV_ASSESSMENT },
      },
    },
    orderBy: { createdAt: "desc" },
    include: {
      responsibleClinic: { select: { name: true } },
      targetEntry: {
        select: {
          id: true,
          recordType: true,
          targetType: true,
          targetId: true,
        },
      },
      resolvedByStaff: { select: { fullName: true } },
    },
  });

  const correctionRequests = rows.map((req) => ({
    id: req.id,
    targetEntryId: req.targetEntryId,
    targetRecordType: req.targetEntry.recordType,
    targetType: req.targetEntry.targetType,
    targetId: req.targetEntry.targetId,
    responsibleClinicId: req.responsibleClinicId,
    responsibleClinicName: req.responsibleClinic.name,
    note: req.note,
    status: req.status,
    linkedCorrectionEntryId: req.linkedCorrectionEntryId,
    resolvedByName: req.resolvedByStaff?.fullName ?? null,
    createdAt: req.createdAt.toISOString(),
    resolvedAt: req.resolvedAt ? req.resolvedAt.toISOString() : null,
  }));

  return jsonOk({ correctionRequests });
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

  const parsed = createCorrectionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { targetEntryId, note } = parsed.data;

  const entry = await prisma.recordEntry.findUnique({
    where: { id: targetEntryId },
    select: {
      id: true,
      origin: true,
      creatingClinicId: true,
      recordType: true,
      targetType: true,
      targetId: true,
      successorEntry: { select: { id: true } },
    },
  });

  if (!entry || entry.recordType === RecordType.CONFIDENTIAL_IPV_ASSESSMENT) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  // Verify the mother owns the underlying pregnancy or child record
  let ownsTarget = false;
  if (entry.targetType === GrantTargetType.PREGNANCY) {
    const ownedPregnancy = await prisma.pregnancyEpisode.findFirst({
      where: { id: entry.targetId, motherId },
      select: { id: true },
    });
    ownsTarget = ownedPregnancy !== null;
  } else if (entry.targetType === GrantTargetType.CHILD) {
    const ownedChild = await prisma.childProfile.findFirst({
      where: { id: entry.targetId, motherId },
      select: { id: true },
    });
    ownsTarget = ownedChild !== null;
  }

  if (!ownsTarget) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (
    entry.origin !== RecordOrigin.CLINIC_RECORDED ||
    !entry.creatingClinicId
  ) {
    return jsonError(
      "INVALID_TARGET_ORIGIN",
      "You can correct your own entries directly without submitting a clinic request.",
      400,
    );
  }

  if (entry.successorEntry !== null) {
    return jsonError(
      "ALREADY_CORRECTED",
      "Only the latest version of an entry can have a correction requested.",
      409,
    );
  }

  const existingOpen = await prisma.correctionRequest.findFirst({
    where: {
      targetEntryId: entry.id,
      motherId,
      status: CorrectionRequestState.OPEN,
    },
    select: { id: true },
  });

  if (existingOpen) {
    return jsonError(
      "DUPLICATE_CORRECTION_REQUEST",
      "A correction request for this entry is already pending review.",
      409,
    );
  }

  const responsibleClinicId = entry.creatingClinicId;
  const faultHeader = request.headers.get("x-test-fault-secret");

  class CorrectionRequestConflictError extends Error {
    constructor(
      public readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }

  try {
    const correctionRequest = await runAuditedTransaction(async (tx) => {
      const freshEntry = await tx.recordEntry.findUnique({
        where: { id: entry.id },
        select: { successorEntry: { select: { id: true } } },
      });
      if (freshEntry?.successorEntry) {
        throw new CorrectionRequestConflictError(
          "ALREADY_CORRECTED",
          "Only the latest version of an entry can have a correction requested.",
        );
      }

      const concurrentOpen = await tx.correctionRequest.findFirst({
        where: {
          targetEntryId: entry.id,
          motherId,
          status: CorrectionRequestState.OPEN,
        },
        select: { id: true },
      });
      if (concurrentOpen) {
        throw new CorrectionRequestConflictError(
          "DUPLICATE_CORRECTION_REQUEST",
          "A correction request for this entry is already pending review.",
        );
      }

      const created = await tx.correctionRequest.create({
        data: {
          targetEntryId: entry.id,
          motherId,
          responsibleClinicId,
          note,
          status: CorrectionRequestState.OPEN,
        },
        include: {
          responsibleClinic: { select: { name: true } },
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          clinicId: responsibleClinicId,
          actionType: "CORRECTION_REQUEST_CREATE",
          targetType: "CORRECTION_REQUEST",
          targetId: created.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: created.id,
        targetEntryId: created.targetEntryId,
        targetRecordType: entry.recordType,
        responsibleClinicId: created.responsibleClinicId,
        responsibleClinicName: created.responsibleClinic.name,
        note: created.note,
        status: created.status,
        createdAt: created.createdAt.toISOString(),
        resolvedAt: null,
      };
    });

    return jsonOk({ correctionRequest }, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof CorrectionRequestConflictError) {
      return jsonError(error.code, error.message, 409);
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
