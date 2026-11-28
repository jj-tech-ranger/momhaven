import { z } from "zod";
import {
  AuditOutcome,
  ChildSex,
  ChildState,
  GrantTargetType,
  ProposalState,
  RecordOrigin,
  RecordType,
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
import { formatDateOnly, isValidUuid } from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const decideProposalSchema = z.object({
  decision: z.enum(["CONFIRMED", "REJECTED"]),
  fullName: z
    .string()
    .trim()
    .max(120, "Full name must be 120 characters or fewer.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
  sex: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]).optional(),
  birthWeightG: z
    .number()
    .int("Birth weight must be a whole number in grams.")
    .min(200, "Birth weight must be at least 200 g.")
    .max(8000, "Birth weight must be 8000 g or less.")
    .optional()
    .nullable(),
  birthLengthCm: z
    .number()
    .min(20, "Birth length must be at least 20 cm.")
    .max(80, "Birth length must be 80 cm or less.")
    .optional()
    .nullable(),
});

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = decideProposalSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const proposal = await prisma.childProfileProposal.findFirst({
    where: {
      id,
      motherId,
    },
  });

  if (!proposal) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (proposal.state === ProposalState.ON_HOLD) {
    return jsonError(
      "PROPOSAL_ON_HOLD",
      "This child proposal is on hold while conflicting birth reports are resolved.",
      409,
    );
  }

  if (proposal.state !== ProposalState.PENDING) {
    return jsonError(
      "PROPOSAL_ALREADY_DECIDED",
      "This child proposal has already been decided.",
      409,
    );
  }

  const { decision, fullName, sex, birthWeightG, birthLengthCm } = parsed.data;
  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const result = await runAuditedTransaction(async (tx) => {
      const nextState =
        decision === "CONFIRMED"
          ? ProposalState.CONFIRMED
          : ProposalState.REJECTED;

      const updatedProposal = await tx.childProfileProposal.update({
        where: { id: proposal.id },
        data: {
          state: nextState,
          decidedAt: now,
        },
      });

      let childProfile: {
        id: string;
        currentState: ChildState;
        fullName: string | null;
        sex: ChildSex;
        dateOfBirth: string;
        birthWeightG: number | null;
        birthLengthCm: number | null;
      } | null = null;

      if (decision === "CONFIRMED") {
        const existingChild = await tx.childProfile.findUnique({
          where: { newbornOutcomeId: proposal.newbornOutcomeId },
          select: { id: true },
        });

        if (existingChild) {
          throw new Error("CHILD_ALREADY_EXISTS");
        }

        const chosenSex: ChildSex =
          sex === "FEMALE"
            ? ChildSex.FEMALE
            : sex === "MALE"
              ? ChildSex.MALE
              : sex === "UNSPECIFIED"
                ? ChildSex.UNSPECIFIED
                : proposal.sex;

        const chosenName = fullName ?? proposal.provisionalName ?? null;

        const createdChild = await tx.childProfile.create({
          data: {
            motherId,
            newbornOutcomeId: proposal.newbornOutcomeId,
            currentState: ChildState.ACTIVE,
          },
        });

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CHILD_PROFILE,
            targetType: GrantTargetType.CHILD,
            targetId: createdChild.id,
            origin: RecordOrigin.MOTHER_REPORTED,
            authorUserId: auth.user.userId,
            creatingClinicId: null,
            eventDate: proposal.birthDate,
          },
        });

        const profileEntry = await tx.childProfileEntry.create({
          data: {
            entryId: recordEntry.id,
            childId: createdChild.id,
            fullName: chosenName,
            sex: chosenSex,
            dateOfBirth: proposal.birthDate,
            birthWeightG: birthWeightG ?? null,
            birthLengthCm: birthLengthCm ?? null,
            isCurrent: true,
          },
        });

        await tx.childLifecycleHistory.create({
          data: {
            childId: createdChild.id,
            state: ChildState.ACTIVE,
            effectiveDate: proposal.birthDate,
            isCurrent: true,
          },
        });

        childProfile = {
          id: createdChild.id,
          currentState: createdChild.currentState,
          fullName: profileEntry.fullName,
          sex: profileEntry.sex,
          dateOfBirth: formatDateOnly(profileEntry.dateOfBirth),
          birthWeightG: profileEntry.birthWeightG,
          birthLengthCm:
            profileEntry.birthLengthCm !== null
              ? Number(profileEntry.birthLengthCm)
              : null,
        };
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType:
            decision === "CONFIRMED"
              ? "CHILD_PROPOSAL_CONFIRM"
              : "CHILD_PROPOSAL_REJECT",
          targetType: "CHILD_PROFILE_PROPOSAL",
          targetId: proposal.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        proposal: {
          id: updatedProposal.id,
          newbornOutcomeId: updatedProposal.newbornOutcomeId,
          state: updatedProposal.state,
          provisionalName: updatedProposal.provisionalName,
          sex: updatedProposal.sex,
          birthDate: formatDateOnly(updatedProposal.birthDate),
          decidedAt: updatedProposal.decidedAt
            ? updatedProposal.decidedAt.toISOString()
            : null,
        },
        childProfile,
      };
    });

    return jsonOk(result);
  } catch (error: unknown) {
    if (error instanceof Error && error.message === "CHILD_ALREADY_EXISTS") {
      return jsonError(
        "CHILD_ALREADY_EXISTS",
        "A child profile already exists for this newborn outcome.",
        409,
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
