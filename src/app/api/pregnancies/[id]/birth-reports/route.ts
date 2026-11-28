import { z } from "zod";
import {
  AuditOutcome,
  BirthOutcome,
  ChildSex,
  GrantTargetType,
  PregnancyState,
  ProposalState,
  RecordOrigin,
  RecordType,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import {
  deriveVerificationStatus,
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const newbornInputSchema = z.object({
  existingOutcomeId: z.string().uuid("Invalid newborn outcome ID.").optional(),
  birthDate: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid birth date (YYYY-MM-DD).",
    )
    .refine(
      (value) => !isFutureInNairobi(value),
      "Birth date cannot be in the future.",
    ),
  birthTime: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null))
    .refine(
      (value) => value === null || TIME_HH_MM_REGEX.test(value),
      "Enter a valid birth time (HH:MM).",
    ),
  modeOfBirth: z
    .string()
    .trim()
    .min(1, "Enter the mode of birth.")
    .max(100, "Mode of birth must be 100 characters or fewer."),
  outcome: z.enum(["LIVE_BIRTH", "STILLBIRTH"]),
  provisionalName: z
    .string()
    .trim()
    .max(120, "Name must be 120 characters or fewer.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
  sex: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]).default("UNSPECIFIED"),
});

const createBirthReportsSchema = z.object({
  placeOfBirth: z
    .string()
    .trim()
    .min(1, "Enter the place of birth.")
    .max(200, "Place of birth must be 200 characters or fewer."),
  newborns: z
    .array(newbornInputSchema)
    .min(1, "Add at least one newborn outcome.")
    .max(6, "At most 6 newborn outcomes can be recorded at once."),
});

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

  const pregnancy = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    include: {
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

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (!pregnancy.birthEvent) {
    return jsonOk({
      birthEvent: null,
      newbornOutcomes: [],
      reports: [],
      proposals: [],
    });
  }

  const birthEvent = {
    id: pregnancy.birthEvent.id,
    pregnancyId: pregnancy.birthEvent.pregnancyId,
    createdAt: pregnancy.birthEvent.createdAt.toISOString(),
  };

  const newbornOutcomes = pregnancy.birthEvent.newbornOutcomes.map(
    (outcome) => ({
      id: outcome.id,
      outcomeIndex: outcome.outcomeIndex,
      label: outcome.label,
      childProfileId: outcome.childProfile?.id ?? null,
      proposalId: outcome.childProfileProposal?.id ?? null,
      proposalState: outcome.childProfileProposal?.state ?? null,
    }),
  );

  const reports = pregnancy.birthEvent.birthReports.map((report) => ({
    id: report.id,
    entryId: report.entryId,
    newbornOutcomeId: report.newbornOutcomeId,
    birthDate: formatDateOnly(report.birthDate),
    birthTime: report.birthTime,
    modeOfBirth: report.modeOfBirth,
    outcome: report.outcome,
    placeOfBirth: report.placeOfBirth,
    isCurrent: report.isCurrent,
    origin: report.entry.origin,
    authorName: resolveAuthorName(report.entry.authorUser),
    clinicName: report.entry.creatingClinic?.name ?? null,
    verificationStatus: deriveVerificationStatus(
      report.entry.origin,
      report.entry.verificationEvent !== null,
    ),
    entryTimestamp: report.entry.entryTimestamp.toISOString(),
  }));

  const proposals = pregnancy.birthEvent.newbornOutcomes
    .map((outcome) => outcome.childProfileProposal)
    .filter((proposal) => proposal !== null)
    .map((proposal) => ({
      id: proposal.id,
      newbornOutcomeId: proposal.newbornOutcomeId,
      state: proposal.state,
      provisionalName: proposal.provisionalName,
      sex: proposal.sex,
      birthDate: formatDateOnly(proposal.birthDate),
      decidedAt: proposal.decidedAt ? proposal.decidedAt.toISOString() : null,
      createdAt: proposal.createdAt.toISOString(),
    }));

  return jsonOk({
    birthEvent,
    newbornOutcomes,
    reports,
    proposals,
  });
}

export async function POST(request: Request, context: RouteContext) {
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

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const pregnancy = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: { id: true, currentState: true },
  });

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (pregnancy.currentState === PregnancyState.ENDED_WITHOUT_LIVE_BIRTH) {
    return jsonError(
      "PREGNANCY_ENDED_WITHOUT_LIVE_BIRTH",
      "Birth reports cannot be added to a pregnancy closed without a live birth.",
      409,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createBirthReportsSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { placeOfBirth, newborns } = parsed.data;
  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      let birthEvent = await tx.birthEvent.findUnique({
        where: { pregnancyId: pregnancy.id },
      });

      if (!birthEvent) {
        birthEvent = await tx.birthEvent.create({
          data: { pregnancyId: pregnancy.id },
        });
      }

      const existingOutcomes = await tx.newbornOutcome.findMany({
        where: { birthEventId: birthEvent.id },
        orderBy: { outcomeIndex: "asc" },
      });

      let maxOutcomeIndex = existingOutcomes.reduce(
        (max, item) => Math.max(max, item.outcomeIndex),
        0,
      );

      const createdReports: Array<{
        id: string;
        entryId: string;
        newbornOutcomeId: string;
        birthDate: string;
        birthTime: string | null;
        modeOfBirth: string;
        outcome: BirthOutcome;
        placeOfBirth: string;
        origin: RecordOrigin;
      }> = [];

      const touchedProposals = new Map<
        string,
        {
          id: string;
          newbornOutcomeId: string;
          state: ProposalState;
          provisionalName: string | null;
          sex: ChildSex;
          birthDate: string;
        }
      >();

      for (const item of newborns) {
        const birthDateObj = parseIsoDateOnly(item.birthDate);
        if (!birthDateObj) {
          throw new Error("INVALID_BIRTH_DATE");
        }

        let outcomeRowId: string;
        if (item.existingOutcomeId) {
          const matchedOutcome = existingOutcomes.find(
            (existing) => existing.id === item.existingOutcomeId,
          );
          if (!matchedOutcome) {
            throw new Error("INVALID_EXISTING_OUTCOME");
          }
          outcomeRowId = matchedOutcome.id;
        } else {
          maxOutcomeIndex += 1;
          const createdOutcome = await tx.newbornOutcome.create({
            data: {
              birthEventId: birthEvent.id,
              createdByUserId: auth.user.userId,
              outcomeIndex: maxOutcomeIndex,
              label: `Newborn ${maxOutcomeIndex}`,
            },
          });
          outcomeRowId = createdOutcome.id;
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.BIRTH_REPORT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.MOTHER_REPORTED,
            authorUserId: auth.user.userId,
            creatingClinicId: null,
            eventDate: birthDateObj,
          },
        });

        const birthOutcomeEnum =
          item.outcome === "LIVE_BIRTH"
            ? BirthOutcome.LIVE_BIRTH
            : BirthOutcome.STILLBIRTH;

        const birthReport = await tx.birthReport.create({
          data: {
            entryId: recordEntry.id,
            birthEventId: birthEvent.id,
            newbornOutcomeId: outcomeRowId,
            birthDate: birthDateObj,
            birthTime: item.birthTime,
            modeOfBirth: item.modeOfBirth,
            outcome: birthOutcomeEnum,
            placeOfBirth,
            isCurrent: true,
          },
        });

        createdReports.push({
          id: birthReport.id,
          entryId: birthReport.entryId,
          newbornOutcomeId: birthReport.newbornOutcomeId,
          birthDate: formatDateOnly(birthReport.birthDate),
          birthTime: birthReport.birthTime,
          modeOfBirth: birthReport.modeOfBirth,
          outcome: birthReport.outcome,
          placeOfBirth: birthReport.placeOfBirth,
          origin: recordEntry.origin,
        });

        // Evaluate all current birth reports for this newborn outcome
        const currentReportsForOutcome = await tx.birthReport.findMany({
          where: {
            newbornOutcomeId: outcomeRowId,
            isCurrent: true,
          },
          select: { outcome: true },
        });

        const distinctOutcomes = new Set(
          currentReportsForOutcome.map((r) => r.outcome),
        );
        const hasOutcomeDisagreement =
          currentReportsForOutcome.length >= 2 &&
          distinctOutcomes.has(BirthOutcome.LIVE_BIRTH) &&
          distinctOutcomes.has(BirthOutcome.STILLBIRTH);

        const existingProposal = await tx.childProfileProposal.findUnique({
          where: { newbornOutcomeId: outcomeRowId },
        });

        const existingChildProfile = await tx.childProfile.findUnique({
          where: { newbornOutcomeId: outcomeRowId },
          select: { id: true },
        });

        const sexEnum =
          item.sex === "FEMALE"
            ? ChildSex.FEMALE
            : item.sex === "MALE"
              ? ChildSex.MALE
              : ChildSex.UNSPECIFIED;

        if (hasOutcomeDisagreement) {
          const heldProposal = existingProposal
            ? await tx.childProfileProposal.update({
                where: { id: existingProposal.id },
                data: { state: ProposalState.ON_HOLD },
              })
            : await tx.childProfileProposal.create({
                data: {
                  newbornOutcomeId: outcomeRowId,
                  motherId,
                  state: ProposalState.ON_HOLD,
                  provisionalName: item.provisionalName,
                  sex: sexEnum,
                  birthDate: birthDateObj,
                },
              });

          touchedProposals.set(heldProposal.id, {
            id: heldProposal.id,
            newbornOutcomeId: heldProposal.newbornOutcomeId,
            state: heldProposal.state,
            provisionalName: heldProposal.provisionalName,
            sex: heldProposal.sex,
            birthDate: formatDateOnly(heldProposal.birthDate),
          });
        } else if (birthOutcomeEnum === BirthOutcome.LIVE_BIRTH) {
          if (!existingProposal && !existingChildProfile) {
            const newProposal = await tx.childProfileProposal.create({
              data: {
                newbornOutcomeId: outcomeRowId,
                motherId,
                state: ProposalState.PENDING,
                provisionalName: item.provisionalName,
                sex: sexEnum,
                birthDate: birthDateObj,
              },
            });

            touchedProposals.set(newProposal.id, {
              id: newProposal.id,
              newbornOutcomeId: newProposal.newbornOutcomeId,
              state: newProposal.state,
              provisionalName: newProposal.provisionalName,
              sex: newProposal.sex,
              birthDate: formatDateOnly(newProposal.birthDate),
            });
          } else if (existingProposal) {
            touchedProposals.set(existingProposal.id, {
              id: existingProposal.id,
              newbornOutcomeId: existingProposal.newbornOutcomeId,
              state: existingProposal.state,
              provisionalName: existingProposal.provisionalName,
              sex: existingProposal.sex,
              birthDate: formatDateOnly(existingProposal.birthDate),
            });
          }
        }
      }

      let pregnancyState: PregnancyState = pregnancy.currentState;
      if (pregnancy.currentState === PregnancyState.ACTIVE) {
        const allCurrentReports = await tx.birthReport.findMany({
          where: {
            birthEventId: birthEvent.id,
            isCurrent: true,
          },
          select: { outcome: true },
        });

        const hasAnyLiveBirth = allCurrentReports.some(
          (r) => r.outcome === BirthOutcome.LIVE_BIRTH,
        );

        pregnancyState = hasAnyLiveBirth
          ? PregnancyState.CLOSED_WITH_BIRTH
          : PregnancyState.ENDED_WITHOUT_LIVE_BIRTH;

        await tx.pregnancyEpisode.update({
          where: { id: pregnancy.id },
          data: {
            currentState: pregnancyState,
            closedAt: now,
          },
        });

        await tx.pregnancyStateHistory.create({
          data: {
            pregnancyId: pregnancy.id,
            actorUserId: auth.user.userId,
            state: pregnancyState,
          },
        });

        await tx.reminderPlan.updateMany({
          where: {
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            state: ReminderPlanState.PLANNED,
          },
          data: {
            state: ReminderPlanState.CANCELLED,
          },
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "BIRTH_REPORT_CREATE",
          targetType: "PREGNANCY",
          targetId: pregnancy.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        birthEventId: birthEvent.id,
        pregnancyState,
        reports: createdReports,
        proposals: Array.from(touchedProposals.values()),
      };
    });

    return jsonOk(result, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "INVALID_EXISTING_OUTCOME") {
      return jsonError(
        "INVALID_OUTCOME",
        "The selected newborn outcome does not belong to this pregnancy.",
        400,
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
