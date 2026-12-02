import { z } from "zod";
import {
  AuditOutcome,
  GrantState,
  GrantTargetType,
  Prisma,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import { SHARING_NOTICE_VERSION } from "@/lib/consent";
import { prisma } from "@/lib/prisma";

const createGrantSchema = z.object({
  relationshipId: z.string().uuid("Select a valid clinic connection."),
  targetType: z.enum(["PREGNANCY", "CHILD"]),
  targetId: z.string().uuid("Select a valid record."),
  sharingNoticeAcknowledged: z.literal(true, {
    error: "Please acknowledge the sharing notice before granting access.",
  }),
  sharingNoticeVersion: z
    .string()
    .trim()
    .min(1, "Sharing notice version is required.")
    .max(40, "Sharing notice version is too long."),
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

  const rows = await prisma.recordAccessGrant.findMany({
    where: { motherId },
    orderBy: { grantedAt: "desc" },
    include: {
      clinic: { select: { id: true, name: true } },
    },
  });

  const grants = rows.map((row) => ({
    id: row.id,
    relationshipId: row.relationshipId,
    clinicId: row.clinicId,
    clinicName: row.clinic.name,
    targetType: row.targetType,
    pregnancyId: row.pregnancyId,
    childId: row.childId,
    currentState: row.currentState,
    sharingNoticeVersion: row.sharingNoticeVersion,
    sharingNoticeAcknowledgedAt: row.sharingNoticeAcknowledgedAt.toISOString(),
    grantedAt: row.grantedAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
  }));

  return jsonOk({ grants });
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

  const parsed = createGrantSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { relationshipId, targetType, targetId, sharingNoticeVersion } =
    parsed.data;

  if (sharingNoticeVersion !== SHARING_NOTICE_VERSION) {
    return jsonError(
      "INVALID_SHARING_NOTICE_VERSION",
      "Please review and acknowledge the current sharing notice before granting access.",
      400,
    );
  }

  const relationship = await prisma.clinicRelationship.findFirst({
    where: {
      id: relationshipId,
      motherId,
    },
    include: {
      clinic: { select: { id: true, name: true } },
    },
  });

  if (!relationship) {
    return jsonError(
      "FORBIDDEN",
      "This clinic connection is not available.",
      403,
    );
  }

  if (relationship.currentState !== RelationshipState.APPROVED) {
    return jsonError(
      "RELATIONSHIP_NOT_APPROVED",
      "You can only share records with an approved clinic connection.",
      400,
    );
  }

  const isPregnancy = targetType === "PREGNANCY";
  const targetExists = isPregnancy
    ? await prisma.pregnancyEpisode.findFirst({
        where: { id: targetId, motherId },
        select: { id: true },
      })
    : await prisma.childProfile.findFirst({
        where: { id: targetId, motherId },
        select: { id: true },
      });

  if (!targetExists) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const existingActiveGrant = await prisma.recordAccessGrant.findFirst({
    where: {
      clinicId: relationship.clinicId,
      currentState: GrantState.ACTIVE,
      ...(isPregnancy ? { pregnancyId: targetId } : { childId: targetId }),
    },
    select: { id: true },
  });

  if (existingActiveGrant) {
    return jsonError(
      "GRANT_ALREADY_ACTIVE",
      "This record is already shared with this clinic.",
      409,
    );
  }

  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const createdGrant = await runAuditedTransaction(async (tx) => {
      const grant = await tx.recordAccessGrant.create({
        data: {
          relationshipId: relationship.id,
          motherId,
          clinicId: relationship.clinicId,
          targetType: isPregnancy
            ? GrantTargetType.PREGNANCY
            : GrantTargetType.CHILD,
          pregnancyId: isPregnancy ? targetId : null,
          childId: isPregnancy ? null : targetId,
          currentState: GrantState.ACTIVE,
          sharingNoticeVersion,
          sharingNoticeAcknowledgedAt: now,
        },
      });

      await tx.recordAccessGrantStateHistory.create({
        data: {
          grantId: grant.id,
          actorUserId: auth.user.userId,
          state: GrantState.ACTIVE,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          clinicId: relationship.clinicId,
          actionType: "RECORD_ACCESS_GRANT_CREATE",
          targetType: "RECORD_ACCESS_GRANT",
          targetId: grant.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return grant;
    });

    return jsonOk(
      {
        grant: {
          id: createdGrant.id,
          relationshipId: createdGrant.relationshipId,
          clinicId: createdGrant.clinicId,
          clinicName: relationship.clinic.name,
          targetType: createdGrant.targetType,
          pregnancyId: createdGrant.pregnancyId,
          childId: createdGrant.childId,
          currentState: createdGrant.currentState,
          sharingNoticeVersion: createdGrant.sharingNoticeVersion,
          sharingNoticeAcknowledgedAt:
            createdGrant.sharingNoticeAcknowledgedAt.toISOString(),
          grantedAt: createdGrant.grantedAt.toISOString(),
          revokedAt: null,
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "GRANT_ALREADY_ACTIVE",
        "This record is already shared with this clinic.",
        409,
      );
    }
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
