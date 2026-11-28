import { z } from "zod";
import {
  AuditOutcome,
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
import { prisma } from "@/lib/prisma";

const createRelationshipSchema = z.object({
  clinicId: z.string().uuid("Select a valid clinic."),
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

  const rows = await prisma.clinicRelationship.findMany({
    where: { motherId },
    orderBy: { requestedAt: "desc" },
    include: {
      clinic: {
        select: {
          id: true,
          name: true,
          kmhfrCode: true,
          locationSummary: true,
        },
      },
    },
  });

  const relationships = rows.map((row) => ({
    id: row.id,
    clinicId: row.clinicId,
    currentState: row.currentState,
    requestedAt: row.requestedAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
    endedAt: row.endedAt ? row.endedAt.toISOString() : null,
    clinic: row.clinic,
  }));

  return jsonOk({ relationships });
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

  const parsed = createRelationshipSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { clinicId } = parsed.data;

  const clinic = await prisma.clinicFacility.findUnique({
    where: { id: clinicId },
    select: {
      id: true,
      name: true,
      kmhfrCode: true,
      locationSummary: true,
    },
  });

  if (!clinic) {
    return jsonError("NOT_FOUND", "This clinic is not available.", 404);
  }

  const existing = await prisma.clinicRelationship.findFirst({
    where: {
      motherId,
      clinicId,
      currentState: {
        in: [RelationshipState.PENDING, RelationshipState.APPROVED],
      },
    },
    select: { id: true },
  });

  if (existing) {
    return jsonError(
      "RELATIONSHIP_EXISTS",
      "You already have a request or connection with this clinic.",
      409,
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const relationship = await runAuditedTransaction(async (tx) => {
      const created = await tx.clinicRelationship.create({
        data: {
          motherId,
          clinicId,
          currentState: RelationshipState.PENDING,
        },
      });

      await tx.clinicRelationshipStateHistory.create({
        data: {
          relationshipId: created.id,
          actorUserId: auth.user.userId,
          state: RelationshipState.PENDING,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          clinicId,
          actionType: "CLINIC_RELATIONSHIP_REQUEST",
          targetType: "CLINIC_RELATIONSHIP",
          targetId: created.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return created;
    });

    return jsonOk(
      {
        relationship: {
          id: relationship.id,
          clinicId: relationship.clinicId,
          currentState: relationship.currentState,
          requestedAt: relationship.requestedAt.toISOString(),
          decidedAt: null,
          endedAt: null,
          clinic,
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
        "RELATIONSHIP_EXISTS",
        "You already have a request or connection with this clinic.",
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
