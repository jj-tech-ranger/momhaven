import { z } from "zod";
import {
  AuditOutcome,
  GrantTargetType,
  PregnancyState,
  Prisma,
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
  computeEstimateFromDatingEntries,
  computeGestationalEstimate,
  deriveVerificationStatus,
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

const createPregnancySchema = z
  .object({
    lmpDate: optionalDateField,
    eddDate: optionalDateField,
  })
  .superRefine((data, ctx) => {
    if (!data.lmpDate && !data.eddDate) {
      ctx.addIssue({
        code: "custom",
        path: ["lmpDate"],
        message: "Provide a last menstrual period date or an expected due date.",
      });
      return;
    }

    if (data.lmpDate) {
      if (!parseIsoDateOnly(data.lmpDate)) {
        ctx.addIssue({
          code: "custom",
          path: ["lmpDate"],
          message: "Enter a valid calendar date (YYYY-MM-DD).",
        });
      } else if (isFutureInNairobi(data.lmpDate)) {
        ctx.addIssue({
          code: "custom",
          path: ["lmpDate"],
          message: "Last menstrual period date cannot be in the future.",
        });
      }
    }

    if (data.eddDate && !parseIsoDateOnly(data.eddDate)) {
      ctx.addIssue({
        code: "custom",
        path: ["eddDate"],
        message: "Enter a valid calendar date (YYYY-MM-DD).",
      });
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

  const episodes = await prisma.pregnancyEpisode.findMany({
    where: { motherId },
    orderBy: { createdAt: "desc" },
    include: {
      datingEntries: {
        where: { isCurrent: true },
        include: {
          entry: {
            include: {
              creatingClinic: { select: { name: true } },
              verificationEvent: { select: { id: true, verifiedAt: true } },
            },
          },
        },
      },
      _count: {
        select: {
          ancContacts: {
            where: { isCurrent: true },
          },
        },
      },
    },
  });

  const pregnancies = episodes.map((episode) => ({
    id: episode.id,
    currentState: episode.currentState,
    createdAt: episode.createdAt.toISOString(),
    closedAt: episode.closedAt ? episode.closedAt.toISOString() : null,
    ancCount: episode._count.ancContacts,
    gestationalEstimate: computeEstimateFromDatingEntries(
      episode.currentState,
      episode.datingEntries,
    ),
    currentDatingEntries: episode.datingEntries.map((dating) => ({
      id: dating.id,
      entryId: dating.entryId,
      lmpDate: dating.lmpDate ? formatDateOnly(dating.lmpDate) : null,
      eddDate: dating.eddDate ? formatDateOnly(dating.eddDate) : null,
      isCurrent: dating.isCurrent,
      origin: dating.entry.origin,
      clinicName: dating.entry.creatingClinic?.name ?? null,
      verificationStatus: deriveVerificationStatus(
        dating.entry.origin,
        dating.entry.verificationEvent !== null,
      ),
      entryTimestamp: dating.entry.entryTimestamp.toISOString(),
    })),
  }));

  return jsonOk({ pregnancies });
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

  const parsed = createPregnancySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const existingActive = await prisma.pregnancyEpisode.findFirst({
    where: {
      motherId,
      currentState: PregnancyState.ACTIVE,
    },
    select: { id: true },
  });

  if (existingActive) {
    return jsonError(
      "ACTIVE_PREGNANCY_EXISTS",
      "You already have an active pregnancy. Close it before starting a new one.",
      409,
    );
  }

  const { lmpDate, eddDate } = parsed.data;
  const lmpDateObj = lmpDate ? parseIsoDateOnly(lmpDate) : null;
  const eddDateObj = eddDate ? parseIsoDateOnly(eddDate) : null;
  const eventDateObj = lmpDateObj ?? eddDateObj;

  if (!eventDateObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { lmpDate: ["Provide a valid date."] },
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const created = await runAuditedTransaction(async (tx) => {
      const pregnancy = await tx.pregnancyEpisode.create({
        data: {
          motherId,
          currentState: PregnancyState.ACTIVE,
        },
      });

      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.PREGNANCY_DATING,
          targetType: GrantTargetType.PREGNANCY,
          targetId: pregnancy.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          eventDate: eventDateObj,
        },
      });

      const datingEntry = await tx.pregnancyDatingEntry.create({
        data: {
          entryId: recordEntry.id,
          pregnancyId: pregnancy.id,
          lmpDate: lmpDateObj,
          eddDate: eddDateObj,
          isCurrent: true,
        },
      });

      await tx.pregnancyStateHistory.create({
        data: {
          pregnancyId: pregnancy.id,
          actorUserId: auth.user.userId,
          entryId: recordEntry.id,
          state: PregnancyState.ACTIVE,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "PREGNANCY_CREATE",
          targetType: "PREGNANCY",
          targetId: pregnancy.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return { pregnancy, recordEntry, datingEntry };
    });

    const gestationalEstimate = computeGestationalEstimate({
      state: created.pregnancy.currentState,
      motherLmpDate: lmpDate,
      clinicLmpDate: null,
    });

    return jsonOk(
      {
        pregnancy: {
          id: created.pregnancy.id,
          currentState: created.pregnancy.currentState,
          createdAt: created.pregnancy.createdAt.toISOString(),
          closedAt: created.pregnancy.closedAt
            ? created.pregnancy.closedAt.toISOString()
            : null,
        },
        datingEntry: {
          id: created.datingEntry.id,
          entryId: created.datingEntry.entryId,
          pregnancyId: created.datingEntry.pregnancyId,
          lmpDate: created.datingEntry.lmpDate
            ? formatDateOnly(created.datingEntry.lmpDate)
            : null,
          eddDate: created.datingEntry.eddDate
            ? formatDateOnly(created.datingEntry.eddDate)
            : null,
          isCurrent: created.datingEntry.isCurrent,
          origin: created.recordEntry.origin,
          verificationStatus: deriveVerificationStatus(
            created.recordEntry.origin,
            false,
          ),
          entryTimestamp: created.recordEntry.entryTimestamp.toISOString(),
        },
        gestationalEstimate,
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "ACTIVE_PREGNANCY_EXISTS",
        "You already have an active pregnancy. Close it before starting a new one.",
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
