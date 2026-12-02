import { UserRole } from "@/generated/prisma/client";
import {
  parseStoredDangerSigns,
  parseStoredPreviousPregnancies,
  parseStoredUrinalysisFindings,
} from "@/lib/anc-handbook";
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
      bookingProfiles: {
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

  const maternalBookingProfiles = episode.bookingProfiles.map((profile) => ({
    id: profile.id,
    entryId: profile.entryId,
    pregnancyId: profile.pregnancyId,
    isCurrent: profile.isCurrent,
    ancNumber: profile.ancNumber,
    pncNumber: profile.pncNumber,
    groupAnc: profile.groupAnc,
    bookingHeightCm:
      profile.bookingHeightCm !== null ? Number(profile.bookingHeightCm) : null,
    bookingWeightKg:
      profile.bookingWeightKg !== null ? Number(profile.bookingWeightKg) : null,
    bookingBmi:
      profile.bookingBmi !== null ? Number(profile.bookingBmi) : null,
    maritalStatus: profile.maritalStatus,
    county: profile.county,
    subCounty: profile.subCounty,
    ward: profile.ward,
    chuName: profile.chuName,
    educationLevel: profile.educationLevel,
    nextOfKinName: profile.nextOfKinName,
    nextOfKinRelationship: profile.nextOfKinRelationship,
    nextOfKinPhone: profile.nextOfKinPhone,
    surgicalHistory: profile.surgicalHistory,
    hasDiabetes: profile.hasDiabetes,
    hasHypertension: profile.hasHypertension,
    hasBloodTransfusion: profile.hasBloodTransfusion,
    hasTbHistory: profile.hasTbHistory,
    hasMentalIllnessHistory: profile.hasMentalIllnessHistory,
    drugAllergies: profile.drugAllergies,
    otherAllergies: profile.otherAllergies,
    familyMultiplePregnancy: profile.familyMultiplePregnancy,
    familyHistoryOther: profile.familyHistoryOther,
    preconceptionCare: profile.preconceptionCare,
    preconceptionNotes: profile.preconceptionNotes,
    previousPregnancies: parseStoredPreviousPregnancies(
      profile.previousPregnancies,
    ),
    generalExam: profile.generalExam,
    bookingBpSystolic: profile.bookingBpSystolic,
    bookingBpDiastolic: profile.bookingBpDiastolic,
    bookingPulseBpm: profile.bookingPulseBpm,
    cvsExam: profile.cvsExam,
    respiratoryExam: profile.respiratoryExam,
    breastExam: profile.breastExam,
    abdominalExam: profile.abdominalExam,
    genitalExam: profile.genitalExam,
    phq2Q1: profile.phq2Q1,
    phq2Q2: profile.phq2Q2,
    phq2Score: profile.phq2Score,
    phq2Action: profile.phq2Action,
    origin: profile.entry.origin,
    creatingClinicId: profile.entry.creatingClinicId,
    authorName: resolveAuthorName(profile.entry.authorUser),
    clinicName: profile.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      profile.entry.origin,
      profile.entry.verificationEvent !== null,
    ),
    verifiedAt: profile.entry.verificationEvent
      ? profile.entry.verificationEvent.verifiedAt.toISOString()
      : null,
    verifiedBy: profile.entry.verificationEvent?.verifierStaff.fullName ?? null,
    predecessorEntryId: profile.entry.predecessorEntryId,
    correctionReason: profile.entry.correctionReason,
    eventDate: formatDateOnly(profile.entry.eventDate),
    entryTimestamp: profile.entry.entryTimestamp.toISOString(),
  }));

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
    urinalysisDone: contact.urinalysisDone,
    urinalysisFindings: parseStoredUrinalysisFindings(
      contact.urinalysisFindings,
    ),
    pallorPresent: contact.pallorPresent,
    opocusDone: contact.opocusDone,
    phq2Q1: contact.phq2Q1,
    phq2Q2: contact.phq2Q2,
    phq2Score: contact.phq2Score,
    dangerSigns: parseStoredDangerSigns(contact.dangerSigns),
    dangerSignsAction: contact.dangerSignsAction,
    clinicalNotes: contact.clinicalNotes,
    referralNotes: contact.referralNotes,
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
    maternalBookingProfiles,
    datingEntries,
    ancContacts,
  });
}
