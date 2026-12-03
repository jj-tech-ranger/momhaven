import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import type {
  EidResult,
  EidRiskCategory,
  EidTestMilestone,
} from "@/lib/phase3-handbook";
import {
  deriveVerificationStatus,
  formatDateOnly,
  isValidUuid,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

// Explicit opt-in mother read for her child's exposed-infant EID records ONLY.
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
    select: {
      id: true,
      exposedInfantEids: {
        orderBy: [{ sampleDate: "desc" }, { entry: { entryTimestamp: "desc" } }],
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
                include: {
                  verifierStaff: { select: { fullName: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!child) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const exposedInfantEids = child.exposedInfantEids.map((e) => ({
    id: e.id,
    entryId: e.entryId,
    childId: e.childId,
    isCurrent: e.isCurrent,
    testMilestone: e.testMilestone as EidTestMilestone,
    sampleDate: formatDateOnly(e.sampleDate),
    result: e.result as EidResult,
    riskCategory: (e.riskCategory as EidRiskCategory | null) ?? null,
    arvProphylaxisRegimen: e.arvProphylaxisRegimen,
    ctxProphylaxisStarted: e.ctxProphylaxisStarted,
    hepBBirthDoseGiven: e.hepBBirthDoseGiven,
    hepBImmunoglobulinGiven: e.hepBImmunoglobulinGiven,
    notes: e.notes,
    origin: e.entry.origin,
    creatingClinicId: e.entry.creatingClinicId,
    authorName: resolveAuthorName(e.entry.authorUser),
    clinicName: e.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      e.entry.origin,
      e.entry.verificationEvent !== null,
    ),
    verifiedBy: e.entry.verificationEvent?.verifierStaff.fullName ?? null,
    verifiedAt: e.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
    predecessorEntryId: e.entry.predecessorEntryId,
    correctionReason: e.entry.correctionReason,
    entryTimestamp: e.entry.entryTimestamp.toISOString(),
  }));

  return jsonOk({ exposedInfantEids });
}
