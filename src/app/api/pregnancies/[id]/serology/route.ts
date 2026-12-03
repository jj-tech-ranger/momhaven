import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import type {
  SerologyResultOption,
  SerologyTimepoint,
  ViralLoadStage,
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

// Explicit opt-in mother read for her own serology/HIV follow-up records ONLY.
// NEVER returns clinician-only confidential IPV assessments.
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

  const episode = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: {
      id: true,
      serologyFollowups: {
        orderBy: [{ testDate: "desc" }, { entry: { entryTimestamp: "desc" } }],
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

  if (!episode) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const serologyFollowups = episode.serologyFollowups.map((s) => ({
    id: s.id,
    entryId: s.entryId,
    pregnancyId: s.pregnancyId,
    isCurrent: s.isCurrent,
    timepoint: s.timepoint as SerologyTimepoint,
    testDate: formatDateOnly(s.testDate),
    hivResult: (s.hivResult as SerologyResultOption | null) ?? null,
    syphilisResult: (s.syphilisResult as SerologyResultOption | null) ?? null,
    hepatitisBResult:
      (s.hepatitisBResult as SerologyResultOption | null) ?? null,
    prepEligibilityAssessed: s.prepEligibilityAssessed,
    dateTestedPositive: s.dateTestedPositive
      ? formatDateOnly(s.dateTestedPositive)
      : null,
    dateArtInitiated: s.dateArtInitiated
      ? formatDateOnly(s.dateArtInitiated)
      : null,
    artRegimen: s.artRegimen,
    viralLoadStage: (s.viralLoadStage as ViralLoadStage | null) ?? null,
    viralLoadDate: s.viralLoadDate ? formatDateOnly(s.viralLoadDate) : null,
    viralLoadResult: s.viralLoadResult,
    infantFeedingCounselled: s.infantFeedingCounselled,
    exclusiveBfCounselled: s.exclusiveBfCounselled,
    earlyInitiationCounselled: s.earlyInitiationCounselled,
    notes: s.notes,
    origin: s.entry.origin,
    creatingClinicId: s.entry.creatingClinicId,
    authorName: resolveAuthorName(s.entry.authorUser),
    clinicName: s.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      s.entry.origin,
      s.entry.verificationEvent !== null,
    ),
    verifiedBy: s.entry.verificationEvent?.verifierStaff.fullName ?? null,
    verifiedAt: s.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
    predecessorEntryId: s.entry.predecessorEntryId,
    correctionReason: s.entry.correctionReason,
    entryTimestamp: s.entry.entryTimestamp.toISOString(),
  }));

  return jsonOk({ serologyFollowups });
}
