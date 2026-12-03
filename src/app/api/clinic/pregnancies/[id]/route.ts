import {
  AuditOutcome,
  GrantTargetType,
  UserRole,
} from "@/generated/prisma/client";
import {
  type AntenatalInvestigationType,
  type InvestigationResultStatus,
  type OpocusFollowUpOption,
  parseStoredDangerSigns,
  parseStoredPreviousPregnancies,
  parseStoredUrinalysisFindings,
  type PreventiveInterventionCategory,
} from "@/lib/anc-handbook";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth } from "@/lib/auth-guard";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import {
  type CervicalScreeningMethod,
  type DeliveryCadre,
  type DeliveryMode,
  type DeliveryPlace,
  type DeliveryTermStatus,
  type FistulaResult,
  type PostnatalVisitTiming,
  parseBabyDeliveryDrugs,
  parseDeliveryComplications,
  parseMotherDeliveryDrugs,
} from "@/lib/phase3-handbook";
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
          bookingProfiles: {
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
            orderBy: [
              { examDate: "desc" },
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
          // NEVER include serologyFollowups or confidentialIpvAssessments in general pregnancy overview
          deliveryRecords: {
            orderBy: [
              { deliveryDate: "desc" },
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
          maternalPostnatalVisits: {
            orderBy: [
              { visitDate: "desc" },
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
        maternalBookingProfiles: episode.bookingProfiles.map((p) => ({
          id: p.id,
          entryId: p.entryId,
          pregnancyId: p.pregnancyId,
          isCurrent: p.isCurrent,
          ancNumber: p.ancNumber,
          pncNumber: p.pncNumber,
          groupAnc: p.groupAnc,
          bookingHeightCm:
            p.bookingHeightCm !== null ? Number(p.bookingHeightCm) : null,
          bookingWeightKg:
            p.bookingWeightKg !== null ? Number(p.bookingWeightKg) : null,
          bookingBmi: p.bookingBmi !== null ? Number(p.bookingBmi) : null,
          maritalStatus: p.maritalStatus,
          county: p.county,
          subCounty: p.subCounty,
          ward: p.ward,
          chuName: p.chuName,
          educationLevel: p.educationLevel,
          nextOfKinName: p.nextOfKinName,
          nextOfKinRelationship: p.nextOfKinRelationship,
          nextOfKinPhone: p.nextOfKinPhone,
          surgicalHistory: p.surgicalHistory,
          hasDiabetes: p.hasDiabetes,
          hasHypertension: p.hasHypertension,
          hasBloodTransfusion: p.hasBloodTransfusion,
          hasTbHistory: p.hasTbHistory,
          hasMentalIllnessHistory: p.hasMentalIllnessHistory,
          drugAllergies: p.drugAllergies,
          otherAllergies: p.otherAllergies,
          familyMultiplePregnancy: p.familyMultiplePregnancy,
          familyHistoryOther: p.familyHistoryOther,
          preconceptionCare: p.preconceptionCare,
          preconceptionNotes: p.preconceptionNotes,
          previousPregnancies: parseStoredPreviousPregnancies(
            p.previousPregnancies,
          ),
          generalExam: p.generalExam,
          bookingBpSystolic: p.bookingBpSystolic,
          bookingBpDiastolic: p.bookingBpDiastolic,
          bookingPulseBpm: p.bookingPulseBpm,
          cvsExam: p.cvsExam,
          respiratoryExam: p.respiratoryExam,
          breastExam: p.breastExam,
          abdominalExam: p.abdominalExam,
          genitalExam: p.genitalExam,
          phq2Q1: p.phq2Q1,
          phq2Q2: p.phq2Q2,
          phq2Score: p.phq2Score,
          phq2Action: p.phq2Action,
          origin: p.entry.origin,
          creatingClinicId: p.entry.creatingClinicId,
          authorName: resolveAuthorName(p.entry.authorUser),
          clinicName: p.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            p.entry.origin,
            p.entry.verificationEvent !== null,
          ),
          verifiedBy: p.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            p.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: p.entry.predecessorEntryId,
          correctionReason: p.entry.correctionReason,
          eventDate: formatDateOnly(p.entry.eventDate),
          entryTimestamp: p.entry.entryTimestamp.toISOString(),
        })),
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
          urinalysisDone: c.urinalysisDone,
          urinalysisFindings: parseStoredUrinalysisFindings(
            c.urinalysisFindings,
          ),
          pallorPresent: c.pallorPresent,
          opocusDone: c.opocusDone,
          phq2Q1: c.phq2Q1,
          phq2Q2: c.phq2Q2,
          phq2Score: c.phq2Score,
          dangerSigns: parseStoredDangerSigns(c.dangerSigns),
          dangerSignsAction: c.dangerSignsAction,
          clinicalNotes: c.clinicalNotes,
          referralNotes: c.referralNotes,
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
        antenatalInvestigations: episode.antenatalInvestigations.map((inv) => ({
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
        })),
        opocusFindings: episode.opocusFindings.map((f) => ({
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
          verifiedAt:
            f.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: f.entry.predecessorEntryId,
          correctionReason: f.entry.correctionReason,
          entryTimestamp: f.entry.entryTimestamp.toISOString(),
        })),
        preventiveInterventions: episode.preventiveInterventions.map((p) => ({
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
          verifiedAt:
            p.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: p.entry.predecessorEntryId,
          correctionReason: p.entry.correctionReason,
          entryTimestamp: p.entry.entryTimestamp.toISOString(),
        })),
        deliveryRecords: episode.deliveryRecords.map((d) => ({
          id: d.id,
          entryId: d.entryId,
          pregnancyId: d.pregnancyId,
          isCurrent: d.isCurrent,
          deliveryDate: formatDateOnly(d.deliveryDate),
          deliveryTime: d.deliveryTime,
          gestationWeeks: d.gestationWeeks,
          termStatus: (d.termStatus as DeliveryTermStatus | null) ?? null,
          placeOfChildbirth: d.placeOfChildbirth as DeliveryPlace,
          modeOfBirth: d.modeOfBirth as DeliveryMode,
          maternalCondition: d.maternalCondition,
          bpSystolic: d.bpSystolic,
          bpDiastolic: d.bpDiastolic,
          pulseBpm: d.pulseBpm,
          temperatureC: d.temperatureC !== null ? Number(d.temperatureC) : null,
          complications: parseDeliveryComplications(d.complications),
          motherDrugsAdministered: parseMotherDeliveryDrugs(
            d.motherDrugsAdministered,
          ),
          motherOtherDrugs: d.motherOtherDrugs,
          postpartumFpGiven: d.postpartumFpGiven,
          conductedByCadre: (d.conductedByCadre as DeliveryCadre | null) ?? null,
          skinToSkinImmediate: d.skinToSkinImmediate,
          breastfeedingWithin1Hr: d.breastfeedingWithin1Hr,
          apgar1Min: d.apgar1Min,
          apgar5Min: d.apgar5Min,
          apgar10Min: d.apgar10Min,
          resuscitationDone: d.resuscitationDone,
          babyDrugsAdministered: parseBabyDeliveryDrugs(
            d.babyDrugsAdministered,
          ),
          birthLengthCm:
            d.birthLengthCm !== null ? Number(d.birthLengthCm) : null,
          headCircumferenceCm:
            d.headCircumferenceCm !== null
              ? Number(d.headCircumferenceCm)
              : null,
          delayedBathing24Hr: d.delayedBathing24Hr,
          notes: d.notes,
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
        maternalPostnatalVisits: episode.maternalPostnatalVisits.map((v) => ({
          id: v.id,
          entryId: v.entryId,
          pregnancyId: v.pregnancyId,
          isCurrent: v.isCurrent,
          visitTiming: v.visitTiming as PostnatalVisitTiming,
          visitDate: formatDateOnly(v.visitDate),
          bpSystolic: v.bpSystolic,
          bpDiastolic: v.bpDiastolic,
          temperatureC: v.temperatureC !== null ? Number(v.temperatureC) : null,
          pulseBpm: v.pulseBpm,
          respiratoryRate: v.respiratoryRate,
          generalCondition: v.generalCondition,
          breastExam: v.breastExam,
          csWoundStatus: v.csWoundStatus,
          sutureLineStatus: v.sutureLineStatus,
          uterineInvolution: v.uterineInvolution,
          pelvicExam: v.pelvicExam,
          episiotomyOrTear: v.episiotomyOrTear,
          fistulaScreened: v.fistulaScreened,
          fistulaResult: (v.fistulaResult as FistulaResult | null) ?? null,
          lochiaNotes: v.lochiaNotes,
          haemoglobinGdl:
            v.haemoglobinGdl !== null ? Number(v.haemoglobinGdl) : null,
          fpCounselled: v.fpCounselled,
          fpMethod: v.fpMethod,
          cervicalCancerScreened: v.cervicalCancerScreened,
          cervicalScreeningMethod:
            (v.cervicalScreeningMethod as CervicalScreeningMethod | null) ??
            null,
          cervicalScreeningResult: v.cervicalScreeningResult,
          breastCancerExamResult: v.breastCancerExamResult,
          groupPncEnrolled: v.groupPncEnrolled,
          phq2Q1: v.phq2Q1,
          phq2Q2: v.phq2Q2,
          phq2Score: v.phq2Score,
          clinicalNotes: v.clinicalNotes,
          nextVisitDate: v.nextVisitDate
            ? formatDateOnly(v.nextVisitDate)
            : null,
          origin: v.entry.origin,
          creatingClinicId: v.entry.creatingClinicId,
          authorName: resolveAuthorName(v.entry.authorUser),
          clinicName: v.entry.creatingClinic?.name ?? null,
          verificationStatus: deriveVerificationStatus(
            v.entry.origin,
            v.entry.verificationEvent !== null,
          ),
          verifiedBy: v.entry.verificationEvent?.verifierStaff.fullName ?? null,
          verifiedAt:
            v.entry.verificationEvent?.verifiedAt.toISOString() ?? null,
          predecessorEntryId: v.entry.predecessorEntryId,
          correctionReason: v.entry.correctionReason,
          entryTimestamp: v.entry.entryTimestamp.toISOString(),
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
