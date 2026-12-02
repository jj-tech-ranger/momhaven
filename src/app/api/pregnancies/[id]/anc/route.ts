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
import {
  ANC_MAX_CONTACT_NUMBER,
  ANC_MIN_CONTACT_NUMBER,
  parseStoredDangerSigns,
  parseStoredUrinalysisFindings,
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
  resolveAuthorName,
} from "@/lib/pregnancy";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ id: string }>;
}

const optionalDateField = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const createMotherAncSchema = z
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
  })
  .strict();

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
    select: { id: true },
  });

  if (!pregnancy) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const rows = await prisma.ancContact.findMany({
    where: { pregnancyId: pregnancy.id },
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
  });

  const ancContacts = rows.map((contact) => ({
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

  return jsonOk({ ancContacts });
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

  if (pregnancy.currentState !== PregnancyState.ACTIVE) {
    return jsonError(
      "PREGNANCY_NOT_ACTIVE",
      "Antenatal contacts can only be added to an active pregnancy.",
      400,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createMotherAncSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { contactNumber, contactDate, nextVisitDate } = parsed.data;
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

  const duplicate = await prisma.ancContact.findFirst({
    where: {
      pregnancyId: pregnancy.id,
      origin: RecordOrigin.MOTHER_REPORTED,
      contactNumber,
      isCurrent: true,
    },
    select: { id: true },
  });

  if (duplicate) {
    return jsonError(
      "DUPLICATE_ANC_CONTACT",
      `Contact number ${contactNumber} is already recorded. Use correction to update it.`,
      409,
    );
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const created = await runAuditedTransaction(async (tx) => {
      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.ANC_CONTACT,
          targetType: GrantTargetType.PREGNANCY,
          targetId: pregnancy.id,
          origin: RecordOrigin.MOTHER_REPORTED,
          authorUserId: auth.user.userId,
          creatingClinicId: null,
          eventDate: contactDateObj,
        },
      });

      const ancContact = await tx.ancContact.create({
        data: {
          entryId: recordEntry.id,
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
          actionType: "ANC_CONTACT_CREATE",
          targetType: "ANC_CONTACT",
          targetId: recordEntry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return { recordEntry, ancContact };
    });

    return jsonOk(
      {
        ancContact: {
          id: created.ancContact.id,
          entryId: created.ancContact.entryId,
          pregnancyId: created.ancContact.pregnancyId,
          origin: created.ancContact.origin,
          contactNumber: created.ancContact.contactNumber,
          contactDate: formatDateOnly(created.ancContact.contactDate),
          nextVisitDate: created.ancContact.nextVisitDate
            ? formatDateOnly(created.ancContact.nextVisitDate)
            : null,
          isCurrent: created.ancContact.isCurrent,
          verificationStatus: deriveVerificationStatus(
            created.ancContact.origin,
            false,
          ),
          entryTimestamp: created.recordEntry.entryTimestamp.toISOString(),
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
