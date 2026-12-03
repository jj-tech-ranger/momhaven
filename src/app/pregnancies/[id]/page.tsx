import { notFound, redirect } from "next/navigation";
import type { SerializedObstetricSummary } from "@/components/MotherObstetricForm";
import { MotherShell } from "@/components/MotherShell";
import {
  PregnancyDetailClient,
  type SerializedAncContact,
  type SerializedBirthInfo,
  type SerializedDatingEntry,
} from "@/components/PregnancyDetailClient";
import { UserRole } from "@/generated/prisma/client";
import {
  type AntenatalInvestigationType,
  type InvestigationResultStatus,
  type OpocusFollowUpOption,
  parseStoredDangerSigns,
  parseStoredPreviousPregnancies,
  parseStoredUrinalysisFindings,
  type PreventiveInterventionCategory,
  type SerializedAntenatalInvestigation,
  type SerializedMaternalBookingProfile,
  type SerializedOpocusFinding,
  type SerializedPreventiveIntervention,
} from "@/lib/anc-handbook";
import {
  computeEstimateFromDatingEntries,
  deriveVerificationStatus,
  formatDateOnly,
  isValidUuid,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";
import { getServerSessionUser } from "@/lib/server-auth";

interface PregnancyDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function PregnancyDetailPage({
  params,
}: PregnancyDetailPageProps) {
  const user = await getServerSessionUser();

  if (!user) {
    redirect("/login");
  }

  if (user.role !== UserRole.MOTHER) {
    redirect("/clinic");
  }

  const motherId = user.motherId;
  if (!motherId) {
    redirect("/home");
  }

  const { id } = await params;
  if (!isValidUuid(id)) {
    notFound();
  }

  const [episode, currentObstetric] = await Promise.all([
    prisma.pregnancyEpisode.findFirst({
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
        antenatalInvestigations: {
          orderBy: [
            { datePerformed: "desc" },
            { entry: { entryTimestamp: "desc" } },
          ],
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
        opocusFindings: {
          orderBy: [{ examDate: "desc" }, { entry: { entryTimestamp: "desc" } }],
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
        preventiveInterventions: {
          orderBy: [
            { dateGiven: "desc" },
            { entry: { entryTimestamp: "desc" } },
          ],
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
        birthEvent: {
          include: {
            newbornOutcomes: {
              orderBy: { outcomeIndex: "asc" },
              include: {
                childProfileProposal: true,
                childProfile: { select: { id: true } },
              },
            },
            birthReports: {
              orderBy: { entry: { entryTimestamp: "asc" } },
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
        },
      },
    }),
    prisma.maternalObstetricEntry.findFirst({
      where: {
        motherId,
        isCurrent: true,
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
            creatingClinic: { select: { name: true } },
          },
        },
      },
    }),
  ]);

  if (!episode) {
    notFound();
  }

  const obstetricSummary: SerializedObstetricSummary | null = currentObstetric
    ? {
        entryId: currentObstetric.entryId,
        gravida: currentObstetric.gravida,
        parity: currentObstetric.parity,
        origin: currentObstetric.entry.origin,
        authorName: resolveAuthorName(currentObstetric.entry.authorUser),
        clinicName: currentObstetric.entry.creatingClinic?.name ?? null,
      }
    : null;

  const gestationalEstimate = computeEstimateFromDatingEntries(
    episode.currentState,
    episode.datingEntries,
  );

  const maternalBookingProfiles: SerializedMaternalBookingProfile[] =
    episode.bookingProfiles.map((profile) => ({
      id: profile.id,
      entryId: profile.entryId,
      pregnancyId: profile.pregnancyId,
      isCurrent: profile.isCurrent,
      ancNumber: profile.ancNumber,
      pncNumber: profile.pncNumber,
      groupAnc: profile.groupAnc,
      bookingHeightCm:
        profile.bookingHeightCm !== null
          ? Number(profile.bookingHeightCm)
          : null,
      bookingWeightKg:
        profile.bookingWeightKg !== null
          ? Number(profile.bookingWeightKg)
          : null,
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
      verifiedBy: profile.entry.verificationEvent?.verifierStaff.fullName ?? null,
      verifiedAt:
        profile.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
      predecessorEntryId: profile.entry.predecessorEntryId,
      correctionReason: profile.entry.correctionReason,
      eventDate: formatDateOnly(profile.entry.eventDate),
      entryTimestamp: profile.entry.entryTimestamp.toISOString(),
    }));

  const datingEntries: SerializedDatingEntry[] = episode.datingEntries.map(
    (dating) => ({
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
      verifiedBy: dating.entry.verificationEvent?.verifierStaff.fullName ?? null,
      predecessorEntryId: dating.entry.predecessorEntryId,
      correctionReason: dating.entry.correctionReason,
      entryTimestamp: dating.entry.entryTimestamp.toISOString(),
    }),
  );

  const ancContacts: SerializedAncContact[] = episode.ancContacts.map(
    (contact) => ({
      id: contact.id,
      entryId: contact.entryId,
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
      verifiedBy:
        contact.entry.verificationEvent?.verifierStaff.fullName ?? null,
      predecessorEntryId: contact.entry.predecessorEntryId,
      correctionReason: contact.entry.correctionReason,
      entryTimestamp: contact.entry.entryTimestamp.toISOString(),
    }),
  );

  const antenatalInvestigations: SerializedAntenatalInvestigation[] =
    episode.antenatalInvestigations.map((inv) => ({
      id: inv.id,
      entryId: inv.entryId,
      pregnancyId: inv.pregnancyId,
      isCurrent: inv.isCurrent,
      investigationType: inv.investigationType as AntenatalInvestigationType,
      datePerformed: formatDateOnly(inv.datePerformed),
      resultValue: inv.resultValue,
      resultUnit: inv.resultUnit,
      resultStatus: inv.resultStatus as InvestigationResultStatus,
      facilityOrLab: inv.facilityOrLab,
      contactNumber: inv.contactNumber,
      followUpAction: inv.followUpAction,
      notes: inv.notes,
      origin: inv.entry.origin,
      creatingClinicId: inv.entry.creatingClinicId,
      authorName: resolveAuthorName(inv.entry.authorUser),
      clinicName: inv.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        inv.entry.origin,
        inv.entry.verificationEvent !== null,
      ),
      verifiedBy: inv.entry.verificationEvent?.verifierStaff.fullName ?? null,
      verifiedAt:
        inv.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
      predecessorEntryId: inv.entry.predecessorEntryId,
      correctionReason: inv.entry.correctionReason,
      entryTimestamp: inv.entry.entryTimestamp.toISOString(),
    }));

  const opocusFindings: SerializedOpocusFinding[] = episode.opocusFindings.map(
    (f) => ({
      id: f.id,
      entryId: f.entryId,
      pregnancyId: f.pregnancyId,
      isCurrent: f.isCurrent,
      trimester: f.trimester,
      examDate: formatDateOnly(f.examDate),
      contactNumber: f.contactNumber,
      singleFetusNormal: f.singleFetusNormal,
      fetusCount: f.fetusCount,
      placentaFundalNormal: f.placentaFundalNormal,
      placentaLocation: f.placentaLocation,
      presentationCephalicNormal: f.presentationCephalicNormal,
      fetalPresentation: f.fetalPresentation,
      lieLongitudinalNormal: f.lieLongitudinalNormal,
      fetalLie: f.fetalLie,
      sdvpNormal: f.sdvpNormal,
      sdvpCm: f.sdvpCm !== null ? Number(f.sdvpCm) : null,
      fhrNormal: f.fhrNormal,
      fhrBpm: f.fhrBpm,
      biometricsCorrelateNormal: f.biometricsCorrelateNormal,
      followUpCare: f.followUpCare as OpocusFollowUpOption,
      notes: f.notes,
      origin: f.entry.origin,
      creatingClinicId: f.entry.creatingClinicId,
      authorName: resolveAuthorName(f.entry.authorUser),
      clinicName: f.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        f.entry.origin,
        f.entry.verificationEvent !== null,
      ),
      verifiedBy: f.entry.verificationEvent?.verifierStaff.fullName ?? null,
      verifiedAt: f.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
      predecessorEntryId: f.entry.predecessorEntryId,
      correctionReason: f.entry.correctionReason,
      entryTimestamp: f.entry.entryTimestamp.toISOString(),
    }),
  );

  const preventiveInterventions: SerializedPreventiveIntervention[] =
    episode.preventiveInterventions.map((p) => ({
      id: p.id,
      entryId: p.entryId,
      pregnancyId: p.pregnancyId,
      isCurrent: p.isCurrent,
      category: p.category as PreventiveInterventionCategory,
      itemName: p.itemName,
      doseNumber: p.doseNumber,
      contactNumber: p.contactNumber,
      gestationWeeks: p.gestationWeeks,
      quantityDispensed: p.quantityDispensed,
      dosageInstructions: p.dosageInstructions,
      dateGiven: formatDateOnly(p.dateGiven),
      nextDueDate: p.nextDueDate ? formatDateOnly(p.nextDueDate) : null,
      continued: p.continued,
      adherenceNotes: p.adherenceNotes,
      origin: p.entry.origin,
      creatingClinicId: p.entry.creatingClinicId,
      authorName: resolveAuthorName(p.entry.authorUser),
      clinicName: p.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        p.entry.origin,
        p.entry.verificationEvent !== null,
      ),
      verifiedBy: p.entry.verificationEvent?.verifierStaff.fullName ?? null,
      verifiedAt: p.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
      predecessorEntryId: p.entry.predecessorEntryId,
      correctionReason: p.entry.correctionReason,
      entryTimestamp: p.entry.entryTimestamp.toISOString(),
    }));

  const outcomeLabelById = new Map(
    (episode.birthEvent?.newbornOutcomes ?? []).map((outcome) => [
      outcome.id,
      outcome.label,
    ]),
  );

  const birthInfo: SerializedBirthInfo | null = episode.birthEvent
    ? {
        reports: episode.birthEvent.birthReports
          .filter((report) => report.isCurrent)
          .map((report) => ({
            id: report.id,
            entryId: report.entryId,
            newbornLabel:
              outcomeLabelById.get(report.newbornOutcomeId) ?? "Newborn",
            birthDate: formatDateOnly(report.birthDate),
            birthTime: report.birthTime,
            modeOfBirth: report.modeOfBirth,
            outcome: report.outcome,
            placeOfBirth: report.placeOfBirth,
            origin: report.entry.origin,
            authorName: resolveAuthorName(report.entry.authorUser),
            clinicName: report.entry.creatingClinic?.name ?? null,
            verificationStatus: deriveVerificationStatus(
              report.entry.origin,
              report.entry.verificationEvent !== null,
            ),
          })),
        proposals: episode.birthEvent.newbornOutcomes
          .map((outcome) => outcome.childProfileProposal)
          .filter((proposal) => proposal !== null)
          .map((proposal) => ({
            id: proposal.id,
            state: proposal.state,
            provisionalName: proposal.provisionalName,
            sex: proposal.sex,
            birthDate: formatDateOnly(proposal.birthDate),
          })),
      }
    : null;

  return (
    <MotherShell activeTab="journey">
      <PregnancyDetailClient
        pregnancy={{
          id: episode.id,
          currentState: episode.currentState,
          createdAt: formatDateOnly(episode.createdAt),
          closedAt: episode.closedAt ? formatDateOnly(episode.closedAt) : null,
        }}
        gestationalEstimate={gestationalEstimate}
        maternalBookingProfiles={maternalBookingProfiles}
        datingEntries={datingEntries}
        ancContacts={ancContacts}
        antenatalInvestigations={antenatalInvestigations}
        opocusFindings={opocusFindings}
        preventiveInterventions={preventiveInterventions}
        birthInfo={birthInfo}
        obstetricSummary={obstetricSummary}
      />
    </MotherShell>
  );
}
