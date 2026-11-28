import { NextResponse } from "next/server";
import { z } from "zod";
import {
  AuditOutcome,
  ChildSex,
  ChildState,
  DuplicateChoice,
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
import {
  computeEffectiveChildState,
  computeElapsedAge,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import { todayInNairobi } from "@/lib/clock";
import {
  formatDateOnly,
  isFutureInNairobi,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

const optionalDateField = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const duplicateResolutionSchema = z.object({
  choice: z.enum(["SAME_CHILD", "DIFFERENT_CHILD"]),
  reason: z
    .string()
    .trim()
    .min(1, "Enter a reason for this choice.")
    .max(500, "Reason must be 500 characters or fewer."),
  matchedChildId: z.string().uuid().optional().nullable(),
  matchedProposalId: z.string().uuid().optional().nullable(),
});

const createChildSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .max(120, "Full name must be 120 characters or fewer.")
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
    sex: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]),
    dateOfBirth: z
      .string()
      .trim()
      .refine(
        (value) => parseIsoDateOnly(value) !== null,
        "Enter a valid date of birth (YYYY-MM-DD).",
      )
      .refine(
        (value) => !isFutureInNairobi(value),
        "Date of birth cannot be in the future.",
      )
      .refine(
        (value) => !isOnOrAfterSixthBirthday(todayInNairobi(), value),
        "Only children under 6 years old can be added.",
      ),
    dateFirstSeen: optionalDateField,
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
    duplicateResolution: duplicateResolutionSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.dateFirstSeen) {
      if (!parseIsoDateOnly(data.dateFirstSeen)) {
        ctx.addIssue({
          code: "custom",
          path: ["dateFirstSeen"],
          message: "Enter a valid calendar date (YYYY-MM-DD).",
        });
      } else if (isFutureInNairobi(data.dateFirstSeen)) {
        ctx.addIssue({
          code: "custom",
          path: ["dateFirstSeen"],
          message: "Date first seen cannot be in the future.",
        });
      } else if (data.dateFirstSeen < data.dateOfBirth) {
        ctx.addIssue({
          code: "custom",
          path: ["dateFirstSeen"],
          message: "Date first seen cannot be before date of birth.",
        });
      }
    }
  });

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const todayIso = todayInNairobi();

  const [childRows, proposalRows] = await Promise.all([
    prisma.childProfile.findMany({
      where: { motherId },
      orderBy: { createdAt: "desc" },
      include: {
        profileEntries: {
          where: { isCurrent: true },
          take: 1,
        },
        _count: {
          select: {
            immunizationAdministrations: { where: { isCurrent: true } },
            growthMeasurements: { where: { isCurrent: true } },
          },
        },
      },
    }),
    prisma.childProfileProposal.findMany({
      where: {
        motherId,
        state: { in: [ProposalState.PENDING, ProposalState.ON_HOLD] },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const children = childRows.map((child) => {
    const currentEntry = child.profileEntries[0] ?? null;
    const dobIso = currentEntry
      ? formatDateOnly(currentEntry.dateOfBirth)
      : formatDateOnly(child.createdAt);
    const effectiveState = computeEffectiveChildState(
      child.currentState,
      dobIso,
    );
    const elapsedAge = computeElapsedAge(dobIso, todayIso);

    return {
      id: child.id,
      storedState: child.currentState,
      effectiveState,
      fullName: currentEntry?.fullName ?? null,
      sex: currentEntry?.sex ?? ChildSex.UNSPECIFIED,
      dateOfBirth: dobIso,
      birthWeightG: currentEntry?.birthWeightG ?? null,
      birthLengthCm:
        currentEntry?.birthLengthCm !== null &&
        currentEntry?.birthLengthCm !== undefined
          ? Number(currentEntry.birthLengthCm)
          : null,
      elapsedAge,
      immunizationCount: child._count.immunizationAdministrations,
      growthCount: child._count.growthMeasurements,
      createdAt: child.createdAt.toISOString(),
    };
  });

  const proposals = proposalRows.map((proposal) => ({
    id: proposal.id,
    newbornOutcomeId: proposal.newbornOutcomeId,
    state: proposal.state,
    provisionalName: proposal.provisionalName,
    sex: proposal.sex,
    birthDate: formatDateOnly(proposal.birthDate),
    createdAt: proposal.createdAt.toISOString(),
  }));

  return jsonOk({ children, proposals });
}

export async function POST(request: Request) {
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createChildSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const {
    fullName,
    sex,
    dateOfBirth,
    dateFirstSeen,
    birthWeightG,
    birthLengthCm,
    duplicateResolution,
  } = parsed.data;

  const dobDate = parseIsoDateOnly(dateOfBirth);
  if (!dobDate) {
    return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
      dateOfBirth: ["Enter a valid date of birth (YYYY-MM-DD)."],
    });
  }

  const firstSeenDate = dateFirstSeen ? parseIsoDateOnly(dateFirstSeen) : null;
  const sexEnum =
    sex === "FEMALE"
      ? ChildSex.FEMALE
      : sex === "MALE"
        ? ChildSex.MALE
        : ChildSex.UNSPECIFIED;

  // Duplicate check: same mother, same DOB, same sex
  const [matchingChildren, matchingProposals] = await Promise.all([
    prisma.childProfile.findMany({
      where: {
        motherId,
        profileEntries: {
          some: {
            isCurrent: true,
            dateOfBirth: dobDate,
            sex: sexEnum,
          },
        },
      },
      include: {
        profileEntries: {
          where: { isCurrent: true },
          take: 1,
        },
      },
    }),
    prisma.childProfileProposal.findMany({
      where: {
        motherId,
        state: { in: [ProposalState.PENDING, ProposalState.ON_HOLD] },
        birthDate: dobDate,
        sex: sexEnum,
      },
    }),
  ]);

  const matches = [
    ...matchingChildren.map((child) => ({
      kind: "CHILD_PROFILE" as const,
      id: child.id,
      fullName: child.profileEntries[0]?.fullName ?? null,
      sex: child.profileEntries[0]?.sex ?? sexEnum,
      dateOfBirth,
      state: child.currentState,
    })),
    ...matchingProposals.map((proposal) => ({
      kind: "PROPOSAL" as const,
      id: proposal.id,
      fullName: proposal.provisionalName,
      sex: proposal.sex,
      dateOfBirth,
      state: proposal.state,
    })),
  ];

  if (matches.length > 0 && !duplicateResolution) {
    return NextResponse.json(
      {
        data: { matches },
        error: {
          code: "POSSIBLE_DUPLICATE_CHILD",
          message:
            "A child record or proposal with the same date of birth and sex already exists. Confirm whether this is the same child or a different child and provide a reason.",
        },
      },
      {
        status: 409,
        headers: { "Cache-Control": "no-store, private" },
      },
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  if (duplicateResolution?.choice === "SAME_CHILD") {
    const matchedChildId =
      duplicateResolution.matchedChildId ?? matchingChildren[0]?.id ?? null;
    const matchedProposalId =
      duplicateResolution.matchedProposalId ?? matchingProposals[0]?.id ?? null;

    if (matchedChildId) {
      const ownedChild = await prisma.childProfile.findFirst({
        where: { id: matchedChildId, motherId },
        select: { id: true },
      });
      if (!ownedChild) {
        return jsonError("NOT_FOUND", "Matched child record is not available.", 404);
      }
    }

    if (matchedProposalId) {
      const ownedProposal = await prisma.childProfileProposal.findFirst({
        where: { id: matchedProposalId, motherId },
        select: { id: true },
      });
      if (!ownedProposal) {
        return jsonError(
          "NOT_FOUND",
          "Matched child proposal is not available.",
          404,
        );
      }
    }

    try {
      await runAuditedTransaction(async (tx) => {
        const resolution = await tx.duplicateChildResolution.create({
          data: {
            motherId,
            matchedChildId,
            matchedProposalId,
            createdChildId: null,
            choice: DuplicateChoice.SAME_CHILD,
            reason: duplicateResolution.reason,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.MOTHER,
            actionType: "CHILD_DUPLICATE_RESOLVED",
            targetType: "DUPLICATE_CHILD_RESOLUTION",
            targetId: resolution.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );
      });

      return jsonOk({
        created: false,
        resolution: "SAME_CHILD",
        matchedChildId,
        matchedProposalId,
      });
    } catch (error: unknown) {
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

  // Create new independent child profile (no match, or DIFFERENT_CHILD resolution)
  try {
    const matchedChildId =
      duplicateResolution?.matchedChildId ?? matchingChildren[0]?.id ?? null;
    const matchedProposalId =
      duplicateResolution?.matchedProposalId ??
      matchingProposals[0]?.id ??
      null;

    const childProfile = await runAuditedTransaction(async (tx) => {
      const createdChild = await tx.childProfile.create({
        data: {
          motherId,
          newbornOutcomeId: null,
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
          eventDate: dobDate,
        },
      });

      const profileEntry = await tx.childProfileEntry.create({
        data: {
          entryId: recordEntry.id,
          childId: createdChild.id,
          fullName,
          sex: sexEnum,
          dateOfBirth: dobDate,
          dateFirstSeen: firstSeenDate,
          birthWeightG: birthWeightG ?? null,
          birthLengthCm: birthLengthCm ?? null,
          isCurrent: true,
        },
      });

      await tx.childLifecycleHistory.create({
        data: {
          childId: createdChild.id,
          state: ChildState.ACTIVE,
          effectiveDate: dobDate,
          isCurrent: true,
        },
      });

      if (duplicateResolution) {
        await tx.duplicateChildResolution.create({
          data: {
            motherId,
            matchedChildId,
            matchedProposalId,
            createdChildId: createdChild.id,
            choice: DuplicateChoice.DIFFERENT_CHILD,
            reason: duplicateResolution.reason,
          },
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "CHILD_PROFILE_CREATE",
          targetType: "CHILD",
          targetId: createdChild.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: createdChild.id,
        storedState: createdChild.currentState,
        effectiveState: computeEffectiveChildState(
          createdChild.currentState,
          dateOfBirth,
        ),
        fullName: profileEntry.fullName,
        sex: profileEntry.sex,
        dateOfBirth,
        dateFirstSeen: profileEntry.dateFirstSeen
          ? formatDateOnly(profileEntry.dateFirstSeen)
          : null,
        birthWeightG: profileEntry.birthWeightG,
        birthLengthCm:
          profileEntry.birthLengthCm !== null
            ? Number(profileEntry.birthLengthCm)
            : null,
        elapsedAge: computeElapsedAge(dateOfBirth, todayInNairobi()),
      };
    });

    return jsonOk({ created: true, childProfile }, { status: 201 });
  } catch (error: unknown) {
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
