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
        datingEntries={datingEntries}
        ancContacts={ancContacts}
        birthInfo={birthInfo}
        obstetricSummary={obstetricSummary}
      />
    </MotherShell>
  );
}
