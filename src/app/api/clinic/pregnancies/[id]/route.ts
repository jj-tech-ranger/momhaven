import {
  AuditOutcome,
  GrantTargetType,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth-guard";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import {
  computeEstimateFromDatingEntries,
  deriveVerificationStatus,
  formatDateOnly,
  isValidUuid,
  resolveAuthorName,
} from "@/lib/pregnancy";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(request: Request, context: RouteContext) {
  const auth = await requireAuth(request, [
    UserRole.HEALTHCARE_WORKER,
    UserRole.CLINIC_ACCOUNT_HOLDER,
  ]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const { id } = await context.params;
  const faultHeader = request.headers.get("x-test-fault-secret");

  if (!isValidUuid(id)) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: GrantTargetType.PREGNANCY,
    targetId: id,
  });

  if (!grant) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: auth.user.role,
            clinicId,
            actionType: "CLINIC_PREGNANCY_VIEW",
            targetType: "PREGNANCY",
            targetId: id,
            outcome: AuditOutcome.DENIED,
          },
          faultHeader,
        );
      });
    } catch (error: unknown) {
      if (error instanceof AuditWriteError) {
        return jsonError(
          "AUDIT_WRITE_FAILED",
          "This record could not be opened right now. Please try again.",
          500,
        );
      }
      throw error;
    }

    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  try {
    const data = await runAuditedTransaction(async (tx) => {
      const episode = await tx.pregnancyEpisode.findUnique({
        where: { id },
        include: {
          mother: {
            select: {
              id: true,
              fullName: true,
              dateOfBirth: true,
              phone: true,
              user: { select: { email: true } },
            },
          },
          datingEntries: {
            orderBy: { entry: { entryTimestamp: "desc" } },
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
            orderBy: [
              { contactDate: "asc" },
              { contactNumber: "asc" },
              { entry: { entryTimestamp: "asc" } },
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
                  childProfile: { select: { id: true, currentState: true } },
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
      });

      if (!episode) {
        return null;
      }

      const currentObstetric = await tx.maternalObstetricEntry.findFirst({
        where: {
          motherId: episode.mother.id,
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
              verificationEvent: {
                include: {
                  verifierStaff: { select: { fullName: true } },
                },
              },
            },
          },
        },
      });

      const correctionRequests = await tx.correctionRequest.findMany({
        where: {
          responsibleClinicId: clinicId,
          targetEntry: {
            targetType: GrantTargetType.PREGNANCY,
            targetId: episode.id,
          },
        },
        orderBy: { createdAt: "desc" },
        include: {
          targetEntry: { select: { id: true, recordType: true } },
          resolvedByStaff: { select: { fullName: true } },
        },
      });

      const gestationalEstimate = computeEstimateFromDatingEntries(
        episode.currentState,
        episode.datingEntries,
      );

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: auth.user.role,
          clinicId,
          actionType: "CLINIC_PREGNANCY_VIEW",
          targetType: "PREGNANCY",
          targetId: episode.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        pregnancy: {
          id: episode.id,
          currentState: episode.currentState,
          createdAt: episode.createdAt.toISOString(),
          closedAt: episode.closedAt ? episode.closedAt.toISOString() : null,
        },
        mother: {
          id: episode.mother.id,
          fullName: episode.mother.fullName,
          dateOfBirth: formatDateOnly(episode.mother.dateOfBirth),
          email: episode.mother.user.email,
          phone: episode.mother.phone,
        },
        obstetricSummary: currentObstetric
          ? {
              entryId: currentObstetric.entryId,
              gravida: currentObstetric.gravida,
              parity: currentObstetric.parity,
              origin: currentObstetric.entry.origin,
              authorName: resolveAuthorName(currentObstetric.entry.authorUser),
              clinicName: currentObstetric.entry.creatingClinic?.name ?? null,
              verificationStatus: deriveVerificationStatus(
                currentObstetric.entry.origin,
                currentObstetric.entry.verificationEvent !== null,
              ),
            }
          : null,
        gestationalEstimate,
        datingEntries: episode.datingEntries.map((d) => ({
          id: d.id,
          entryId: d.entryId,
          lmpDate: d.lmpDate ? formatDateOnly(d.lmpDate) : null,
          eddDate: d.eddDate ? formatDateOnly(d.eddDate) : null,
          isCurrent: d.isCurrent,
          origin: d.entry.origin,
          creatingClinicId: d.entry.creatingClinicId,
          authorName: resolveAuthorName(d.entry.authorUser),
          clinicName: d.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            d.entry.origin,
            d.entry.verificationEvent !== null,
          ),
          verifiedBy: d.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            d.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: d.entry.predecessorEntryId,
          correctionReason: d.entry.correctionReason,
          entryTimestamp: d.entry.entryTimestamp.toISOString(),
        })),
        ancContacts: episode.ancContacts.map((c) => ({
          id: c.id,
          entryId: c.entryId,
          origin: c.origin,
          creatingClinicId: c.entry.creatingClinicId,
          contactNumber: c.contactNumber,
          contactDate: formatDateOnly(c.contactDate),
          nextVisitDate: c.nextVisitDate
            ? formatDateOnly(c.nextVisitDate)
            : null,
          isCurrent: c.isCurrent,
          recordedGestation: c.recordedGestation,
          weightKg: c.weightKg !== null ? Number(c.weightKg) : null,
          bpSystolic: c.bpSystolic,
          bpDiastolic: c.bpDiastolic,
          hbGDl: c.hbGDl !== null ? Number(c.hbGDl) : null,
          muacCm: c.muacCm !== null ? Number(c.muacCm) : null,
          fundalHeightCm:
            c.fundalHeightCm !== null ? Number(c.fundalHeightCm) : null,
          presentation: c.presentation,
          lie: c.lie,
          fetalHeartRate: c.fetalHeartRate,
          fetalMovement: c.fetalMovement,
          authorName: resolveAuthorName(c.entry.authorUser),
          clinicName: c.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            c.origin,
            c.entry.verificationEvent !== null,
          ),
          verifiedBy: c.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            c.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: c.entry.predecessorEntryId,
          correctionReason: c.entry.correctionReason,
          entryTimestamp: c.entry.entryTimestamp.toISOString(),
        })),
        birthEvent: episode.birthEvent
          ? {
              id: episode.birthEvent.id,
              newbornOutcomes: episode.birthEvent.newbornOutcomes.map((o) => ({
                id: o.id,
                outcomeIndex: o.outcomeIndex,
                label: o.label,
                childProfileId: o.childProfile?.id ?? null,
                proposalId: o.childProfileProposal?.id ?? null,
                proposalState: o.childProfileProposal?.state ?? null,
              })),
              birthReports: episode.birthEvent.birthReports.map((r) => ({
                id: r.id,
                entryId: r.entryId,
                newbornOutcomeId: r.newbornOutcomeId,
                birthDate: formatDateOnly(r.birthDate),
                birthTime: r.birthTime,
                modeOfBirth: r.modeOfBirth,
                outcome: r.outcome,
                placeOfBirth: r.placeOfBirth,
                isCurrent: r.isCurrent,
                origin: r.entry.origin,
                creatingClinicId: r.entry.creatingClinicId,
                authorName: resolveAuthorName(r.entry.authorUser),
                clinicName: r.entry.creatingClinic?.name ?? null,
                verificationStatus: deriveVerificationStatus(
                  r.entry.origin,
                  r.entry.verificationEvent !== null,
                ),
                verifiedBy:
                  r.entry.verificationEvent?.verifierStaff.fullName ?? null,
                predecessorEntryId: r.entry.predecessorEntryId,
                correctionReason: r.entry.correctionReason,
                entryTimestamp: r.entry.entryTimestamp.toISOString(),
              })),
              proposals: episode.birthEvent.newbornOutcomes
                .map((o) => o.childProfileProposal)
                .filter((p) => p !== null)
                .map((p) => ({
                  id: p.id,
                  newbornOutcomeId: p.newbornOutcomeId,
                  state: p.state,
                  provisionalName: p.provisionalName,
                  sex: p.sex,
                  birthDate: formatDateOnly(p.birthDate),
                  decidedAt: p.decidedAt ? p.decidedAt.toISOString() : null,
                })),
            }
          : null,
        correctionRequests: correctionRequests.map((req) => ({
          id: req.id,
          targetEntryId: req.targetEntryId,
          targetRecordType: req.targetEntry.recordType,
          note: req.note,
          status: req.status,
          linkedCorrectionEntryId: req.linkedCorrectionEntryId,
          resolvedByName: req.resolvedByStaff?.fullName ?? null,
          createdAt: req.createdAt.toISOString(),
          resolvedAt: req.resolvedAt ? req.resolvedAt.toISOString() : null,
        })),
      };
    });

    if (!data) {
      return jsonError("FORBIDDEN", "You do not have access to this.", 403);
    }

    return jsonOk(data);
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "This record could not be opened right now. Please try again.",
        500,
      );
    }
    throw error;
  }
}
