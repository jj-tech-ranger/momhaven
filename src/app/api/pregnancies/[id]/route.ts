import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import {
  computeEstimateFromDatingEntries,
  deriveVerificationStatus,
  formatDateOnly,
  isValidUuid,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const NOT_FOUND_MESSAGE = "This record is not available.";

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
    return jsonError("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
  }

  const episode = await prisma.pregnancyEpisode.findFirst({
    where: {
      id,
      motherId,
    },
    include: {
      datingEntries: {
        orderBy: {
          entry: { entryTimestamp: "desc" },
        },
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
              creatingClinic: { select: { id: true, name: true } },
              verificationEvent: {
                include: {
                  verifierStaff: { select: { fullName: true } },
                  clinic: { select: { name: true } },
                },
              },
            },
          },
        },
      },
      ancContacts: {
        orderBy: [{ contactDate: "asc" }, { contactNumber: "asc" }],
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
              creatingClinic: { select: { id: true, name: true } },
              verificationEvent: {
                include: {
                  verifierStaff: { select: { fullName: true } },
                  clinic: { select: { name: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!episode) {
    return jsonError("NOT_FOUND", NOT_FOUND_MESSAGE, 404);
  }

  const gestationalEstimate = computeEstimateFromDatingEntries(
    episode.currentState,
    episode.datingEntries,
  );

  const datingEntries = episode.datingEntries.map((dating) => ({
    id: dating.id,
    entryId: dating.entryId,
    lmpDate: dating.lmpDate ? formatDateOnly(dating.lmpDate) : null,
    eddDate: dating.eddDate ? formatDateOnly(dating.eddDate) : null,
    isCurrent: dating.isCurrent,
    origin: dating.entry.origin,
    authorName: resolveAuthorName(dating.entry.authorUser),
    clinicName: dating.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      dating.entry.origin,
      dating.entry.verificationEvent !== null,
    ),
    verifiedAt: dating.entry.verificationEvent
      ? dating.entry.verificationEvent.verifiedAt.toISOString()
      : null,
    verifiedBy: dating.entry.verificationEvent?.verifierStaff.fullName ?? null,
    predecessorEntryId: dating.entry.predecessorEntryId,
    correctionReason: dating.entry.correctionReason,
    eventDate: formatDateOnly(dating.entry.eventDate),
    entryTimestamp: dating.entry.entryTimestamp.toISOString(),
  }));

  const ancContacts = episode.ancContacts.map((contact) => ({
    id: contact.id,
    entryId: contact.entryId,
    pregnancyId: contact.pregnancyId,
    origin: contact.origin,
    contactNumber: contact.contactNumber,
    contactDate: formatDateOnly(contact.contactDate),
    nextVisitDate: contact.nextVisitDate
      ? formatDateOnly(contact.nextVisitDate)
      : null,
    isCurrent: contact.isCurrent,
    recordedGestation: contact.recordedGestation,
    weightKg: contact.weightKg !== null ? Number(contact.weightKg) : null,
    bpSystolic: contact.bpSystolic,
    bpDiastolic: contact.bpDiastolic,
    hbGDl: contact.hbGDl !== null ? Number(contact.hbGDl) : null,
    muacCm: contact.muacCm !== null ? Number(contact.muacCm) : null,
    fundalHeightCm:
      contact.fundalHeightCm !== null ? Number(contact.fundalHeightCm) : null,
    presentation: contact.presentation,
    lie: contact.lie,
    fetalHeartRate: contact.fetalHeartRate,
    fetalMovement: contact.fetalMovement,
    authorName: resolveAuthorName(contact.entry.authorUser),
    clinicName: contact.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      contact.origin,
      contact.entry.verificationEvent !== null,
    ),
    verifiedAt: contact.entry.verificationEvent
      ? contact.entry.verificationEvent.verifiedAt.toISOString()
      : null,
    verifiedBy: contact.entry.verificationEvent?.verifierStaff.fullName ?? null,
    predecessorEntryId: contact.entry.predecessorEntryId,
    correctionReason: contact.entry.correctionReason,
    entryTimestamp: contact.entry.entryTimestamp.toISOString(),
  }));

  return jsonOk({
    pregnancy: {
      id: episode.id,
      currentState: episode.currentState,
      createdAt: episode.createdAt.toISOString(),
      closedAt: episode.closedAt ? episode.closedAt.toISOString() : null,
    },
    gestationalEstimate,
    datingEntries,
    ancContacts,
  });
}
