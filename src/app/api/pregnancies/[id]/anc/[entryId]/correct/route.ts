import { z } from "zod";
import {
  AuditOutcome,
  GrantTargetType,
  Prisma,
  RecordOrigin,
  RecordType,
  UserRole,
} from "@/generated/prisma/client";
import {
  ANC_MAX_CONTACT_NUMBER,
  ANC_MIN_CONTACT_NUMBER,
} from "@/lib/anc-handbook";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import {
  deriveVerificationStatus,
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string; entryId: string }>;
}

const optionalDateField = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const correctMotherAncSchema = z
  .object({
    contactNumber: z
      .number()
      .int(
        `Contact number must be a whole number between ${ANC_MIN_CONTACT_NUMBER} and ${ANC_MAX_CONTACT_NUMBER}.`,
      )
      .min(
        ANC_MIN_CONTACT_NUMBER,
        `Contact number must be between ${ANC_MIN_CONTACT_NUMBER} and ${ANC_MAX_CONTACT_NUMBER}.`,
      )
      .max(
        ANC_MAX_CONTACT_NUMBER,
        `Contact number must be between ${ANC_MIN_CONTACT_NUMBER} and ${ANC_MAX_CONTACT_NUMBER}.`,
      ),
    contactDate: z
      .string()
      .trim()
      .refine(
        (value) => parseIsoDateOnly(value) !== null,
        "Enter a valid calendar date (YYYY-MM-DD).",
      )
      .refine(
        (value) => !isFutureInNairobi(value),
        "Contact date cannot be in the future.",
      ),
    nextVisitDate: optionalDateField.refine(
      (value) => value === null || parseIsoDateOnly(value) !== null,
      "Enter a valid next visit date (YYYY-MM-DD).",
    ),
    correctionReason: z
      .string()
      .trim()
      .min(1, "Enter a reason for this correction.")
      .max(500, "Correction reason must be 500 characters or fewer."),
  })
  .strict();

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

  const { id, entryId } = await context.params;
  if (!isValidUuid(id) || !isValidUuid(entryId)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const pregnancy = await prisma.pregnancyEpisode.findFirst({
    where: { id, motherId },
    select: { id: true },
  });

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const existingContact = await prisma.ancContact.findFirst({
    where: {
      entryId,
      pregnancyId: pregnancy.id,
    },
  });

  if (!existingContact) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  if (existingContact.origin !== RecordOrigin.MOTHER_REPORTED) {
    return jsonError(
      "FORBIDDEN",
      "Clinic-recorded entries can only be updated through a correction request.",
      403,
    );
  }

  if (!existingContact.isCurrent) {
    return jsonError(
      "ENTRY_NOT_CURRENT",
      "Only the latest version of an entry can be corrected.",
      409,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = correctMotherAncSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { contactNumber, contactDate, nextVisitDate, correctionReason } =
    parsed.data;
  const contactDateObj = parseIsoDateOnly(contactDate);
  const nextVisitDateObj = nextVisitDate
    ? parseIsoDateOnly(nextVisitDate)
    : null;

  if (!contactDateObj) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      { contactDate: ["Enter a valid calendar date (YYYY-MM-DD)."] },
    );
  }

  if (contactNumber !== existingContact.contactNumber) {
    const conflictingContact = await prisma.ancContact.findFirst({
      where: {
        pregnancyId: pregnancy.id,
        origin: RecordOrigin.MOTHER_REPORTED,
        contactNumber,
        isCurrent: true,
        NOT: { id: existingContact.id },
      },
      select: { id: true },
    });

    if (conflictingContact) {
      return jsonError(
        "DUPLICATE_ANC_CONTACT",
        `Contact number ${contactNumber} is already recorded. Use correction to update it.`,
        409,
      );
    }
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const corrected = await runAuditedTransaction(async (tx) => {
      await tx.ancContact.update({
        where: { id: existingContact.id },
        data: { isCurrent: false },
      });

      const newEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.ANC_CONTACT,
          targetType: GrantTargetType.PREGNANCY,
          targetId: pregnancy.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          predecessorEntryId: existingContact.entryId,
          correctionReason,
          eventDate: contactDateObj,
        },
      });

      const newContact = await tx.ancContact.create({
        data: {
          entryId: newEntry.id,
          pregnancyId: pregnancy.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          contactNumber,
          contactDate: contactDateObj,
          nextVisitDate: nextVisitDateObj,
          isCurrent: true,
          recordedGestation: null,
          weightKg: null,
          bpSystolic: null,
          bpDiastolic: null,
          hbGDl: null,
          muacCm: null,
          fundalHeightCm: null,
          presentation: null,
          lie: null,
          fetalHeartRate: null,
          fetalMovement: null,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.MOTHER,
          actionType: "ANC_CONTACT_CORRECT",
          targetType: "ANC_CONTACT",
          targetId: newEntry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return { newEntry, newContact };
    });

    return jsonOk(
      {
        ancContact: {
          id: corrected.newContact.id,
          entryId: corrected.newContact.entryId,
          pregnancyId: corrected.newContact.pregnancyId,
          origin: corrected.newContact.origin,
          contactNumber: corrected.newContact.contactNumber,
          contactDate: formatDateOnly(corrected.newContact.contactDate),
          nextVisitDate: corrected.newContact.nextVisitDate
            ? formatDateOnly(corrected.newContact.nextVisitDate)
            : null,
          isCurrent: corrected.newContact.isCurrent,
          predecessorEntryId: corrected.newEntry.predecessorEntryId,
          correctionReason: corrected.newEntry.correctionReason,
          verificationStatus: deriveVerificationStatus(
            corrected.newContact.origin,
            false,
          ),
          entryTimestamp: corrected.newEntry.entryTimestamp.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "DUPLICATE_ANC_CONTACT",
        `Contact number ${contactNumber} is already recorded. Use correction to update it.`,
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
