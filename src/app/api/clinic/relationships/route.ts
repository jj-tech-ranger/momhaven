import {
  AuditOutcome,
  GrantState,
  RelationshipState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth-guard";
import { formatDateOnly } from "@/lib/pregnancy";

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.CLINIC_ACCOUNT_HOLDER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const { pendingRows, approvedRows } = await runAuditedTransaction(
      async (tx) => {
        // AC-18: Pending requests MUST ONLY select motherName, requestedAt, and currentState.
        // Never fetch or expose dateOfBirth, email, phone, or any clinical records before approval.
        const [pendingList, approvedList] = await Promise.all([
          tx.clinicRelationship.findMany({
            where: {
              clinicId,
              currentState: RelationshipState.PENDING,
            },
            orderBy: { requestedAt: "desc" },
            select: {
              id: true,
              currentState: true,
              requestedAt: true,
              mother: {
                select: {
                  fullName: true,
                },
              },
            },
          }),
          tx.clinicRelationship.findMany({
            where: {
              clinicId,
              currentState: RelationshipState.APPROVED,
            },
            orderBy: { decidedAt: "desc" },
            select: {
              id: true,
              motherId: true,
              requestedAt: true,
              decidedAt: true,
              mother: {
                select: {
                  fullName: true,
                  dateOfBirth: true,
                  phone: true,
                  user: {
                    select: {
                      email: true,
                    },
                  },
                },
              },
              _count: {
                select: {
                  recordAccessGrants: {
                    where: { currentState: GrantState.ACTIVE },
                  },
                },
              },
            },
          }),
        ]);

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.CLINIC_ACCOUNT_HOLDER,
            clinicId,
            actionType: "CLINIC_RELATIONSHIP_LIST_VIEWED",
            targetType: "CLINIC_RELATIONSHIP",
            targetId: clinicId,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return { pendingRows: pendingList, approvedRows: approvedList };
      },
    );

    const pending = pendingRows.map((row) => ({
      id: row.id,
      motherName: row.mother.fullName,
      requestedAt: row.requestedAt.toISOString(),
      currentState: row.currentState,
    }));

    const approved = approvedRows.map((row) => ({
      id: row.id,
      motherId: row.motherId,
      motherName: row.mother.fullName,
      dateOfBirth: formatDateOnly(row.mother.dateOfBirth),
      email: row.mother.user.email,
      phone: row.mother.phone,
      requestedAt: row.requestedAt.toISOString(),
      decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
      activeGrantCount: row._count.recordAccessGrants,
    }));

    return jsonOk({ pending, approved });
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "We could not complete your request right now.",
        500,
      );
    }
    throw error;
  }
}
