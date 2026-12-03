import { z } from "zod";
import {
  AuditOutcome,
  BirthOutcome,
  ChildState,
  CorrectionRequestState,
  GrantTargetType,
  Prisma,
  ProposalState,
  RecordOrigin,
  RecordType,
  ReminderPlanState,
  UserRole,
} from "@/generated/prisma/client";
import {
  ANC_MAX_CONTACT_NUMBER,
  ANC_MIN_CONTACT_NUMBER,
  antenatalInvestigationFieldsSchema,
  computeBmi,
  computePhq2Score,
  dangerSignsSchema,
  maternalBookingProfileFieldsSchema,
  opocusFindingFieldsSchema,
  preventiveInterventionFieldsSchema,
  urinalysisFindingsSchema,
} from "@/lib/anc-handbook";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import {
  ANTIGEN_MAP,
  ANTIGEN_VALUES,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { systemClock } from "@/lib/clock";
import {
  formatDateOnly,
  isFutureInNairobi,
  isValidUuid,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import {
  childPostnatalFieldsSchema,
  confidentialIpvFieldsSchema,
  deliveryRecordFieldsSchema,
  exposedInfantEidFieldsSchema,
  maternalPostnatalFieldsSchema,
  serologyFollowupFieldsSchema,
} from "@/lib/phase3-handbook";
import { prisma } from "@/lib/prisma";

interface RouteContext {
  params: Promise<{ entryId: string }>;
}

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const optionalDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

const optionalShortText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

const outerCorrectionSchema = z.object({
  correctionReason: z
    .string()
    .trim()
    .min(1, "Enter a reason for this correction.")
    .max(500, "Correction reason must be 500 characters or fewer."),
  correctionRequestId: z.string().uuid().optional().nullable(),
  payload: z.unknown(),
});

const datingPayloadSchema = z.object({
  lmpDate: optionalDateString,
  eddDate: optionalDateString,
});

const bookingProfilePayloadSchema = maternalBookingProfileFieldsSchema.extend({
  bookingDate: optionalDateString,
});

const ancPayloadSchema = z.object({
  contactNumber: z
    .number()
    .int()
    .min(ANC_MIN_CONTACT_NUMBER)
    .max(ANC_MAX_CONTACT_NUMBER),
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
  recordedGestation: optionalShortText(60),
  weightKg: z.number().gt(0).max(250).optional().nullable(),
  bpSystolic: z.number().int().min(40).max(300).optional().nullable(),
  bpDiastolic: z.number().int().min(20).max(200).optional().nullable(),
  hbGDl: z.number().gt(0).max(30).optional().nullable(),
  muacCm: z.number().gt(0).max(80).optional().nullable(),
  fundalHeightCm: z.number().gt(0).max(60).optional().nullable(),
  presentation: optionalShortText(80),
  lie: optionalShortText(80),
  fetalHeartRate: z.number().int().min(40).max(250).optional().nullable(),
  fetalMovement: z.boolean().optional().nullable(),
  nextVisitDate: optionalDateString,
  urinalysisDone: z.boolean().optional().nullable(),
  urinalysisFindings: urinalysisFindingsSchema,
  pallorPresent: z.boolean().optional().nullable(),
  opocusDone: z.boolean().optional().nullable(),
  phq2Q1: z.number().int().min(0).max(3).optional().nullable(),
  phq2Q2: z.number().int().min(0).max(3).optional().nullable(),
  dangerSigns: dangerSignsSchema,
  dangerSignsAction: optionalShortText(500),
  clinicalNotes: optionalShortText(2000),
  referralNotes: optionalShortText(1000),
});

const birthPayloadSchema = z.object({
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
  modeOfBirth: z.string().trim().min(1).max(100),
  outcome: z.enum(["LIVE_BIRTH", "STILLBIRTH"]),
  placeOfBirth: z.string().trim().min(1).max(200),
});

const immunizationPayloadSchema = z.object({
  antigen: z.enum(ANTIGEN_VALUES),
  doseLabel: z.string().trim().min(1).max(80),
  dateGiven: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    ),
  nextVisitDate: optionalDateString,
});

const growthPayloadSchema = z.object({
  measuredDate: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    ),
  weightKg: z.number().gt(0).max(60).optional().nullable(),
  lengthHeightCm: z.number().gt(0).max(160).optional().nullable(),
});

const lifecyclePayloadSchema = z.object({
  state: z.enum(["ACTIVE", "DECEASED"]),
  effectiveDate: z
    .string()
    .trim()
    .refine(
      (value) => parseIsoDateOnly(value) !== null,
      "Enter a valid calendar date (YYYY-MM-DD).",
    )
    .refine(
      (value) => !isFutureInNairobi(value),
      "Effective date cannot be in the future.",
    ),
});

class DomainHttpError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export async function POST(request: Request, context: RouteContext) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  const staffId = auth.user.staffId;
  if (!clinicId || !staffId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  const { entryId } = await context.params;
  if (!isValidUuid(entryId)) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const target = await prisma.recordEntry.findUnique({
    where: { id: entryId },
    include: {
      successorEntry: { select: { id: true } },
      maternalBookingProfile: true,
      pregnancyDatingEntry: true,
      ancContact: true,
      antenatalInvestigation: true,
      opocusFinding: true,
      preventiveIntervention: true,
      serologyFollowup: true,
      exposedInfantEid: true,
      confidentialIpvAssessment: true,
      deliveryRecord: true,
      maternalPostnatalVisit: true,
      childPostnatalVisit: true,
      birthReport: true,
      immunizationAdministration: true,
      growthMeasurement: true,
      childLifecycleHistory: true,
    },
  });

  if (!target) {
    return jsonError("NOT_FOUND", "This record is not available.", 404);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType: target.targetType,
    targetId: target.targetId,
  });

  if (!grant) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CORRECT",
            targetType: target.recordType,
            targetId: target.id,
            outcome: AuditOutcome.DENIED,
          },
          faultHeader,
        );
      });
    } catch (error: unknown) {
      if (error instanceof AuditWriteError) {
        return jsonError(
          "AUDIT_WRITE_FAILED",
          "Nothing was saved. Please try again.",
          500,
        );
      }
      throw error;
    }

    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  // AC-14 / S3-CR-02: Only creating clinic can correct its own CLINIC_RECORDED entry
  if (
    target.origin === RecordOrigin.CLINIC_RECORDED &&
    target.creatingClinicId !== clinicId
  ) {
    return jsonError(
      "FORBIDDEN_CLINIC_OWNERSHIP",
      "Only the clinic that created this entry can correct it.",
      403,
    );
  }

  if (target.successorEntry !== null) {
    return jsonError(
      "ALREADY_CORRECTED",
      "This entry already has a linked correction. Apply further corrections to the latest version.",
      409,
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const outer = outerCorrectionSchema.safeParse(body);
  if (!outer.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(outer.error),
    );
  }

  const { correctionReason, correctionRequestId, payload } = outer.data;
  const now = systemClock.now();

  try {
    const result = await runAuditedTransaction(async (tx) => {
      if (correctionRequestId) {
        const reqRow = await tx.correctionRequest.findUnique({
          where: { id: correctionRequestId },
          select: {
            id: true,
            responsibleClinicId: true,
            targetEntryId: true,
            status: true,
          },
        });
        if (
          !reqRow ||
          reqRow.responsibleClinicId !== clinicId ||
          reqRow.targetEntryId !== target.id
        ) {
          throw new DomainHttpError(
            "INVALID_CORRECTION_REQUEST",
            "The specified correction request does not match this entry.",
            400,
          );
        }
        if (reqRow.status !== CorrectionRequestState.OPEN) {
          throw new DomainHttpError(
            "CORRECTION_REQUEST_RESOLVED",
            "This correction request has already been resolved.",
            409,
          );
        }
      }

      let newEntryId = "";

      if (target.recordType === RecordType.PREGNANCY_DATING) {
        if (!target.pregnancyDatingEntry) {
          throw new DomainHttpError("NOT_FOUND", "Dating entry not found.", 404);
        }
        const parsed = datingPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const { lmpDate, eddDate } = parsed.data;
        if (!lmpDate && !eddDate) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter at least an LMP date or an expected due date.",
            400,
            { lmpDate: ["Enter an LMP date, an expected due date, or both."] },
          );
        }
        const lmpObj = lmpDate ? parseIsoDateOnly(lmpDate) : null;
        const eddObj = eddDate ? parseIsoDateOnly(eddDate) : null;
        if (lmpDate && (!lmpObj || isFutureInNairobi(lmpDate))) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid LMP date that is not in the future.",
            400,
            { lmpDate: ["Enter a valid LMP date that is not in the future."] },
          );
        }
        if (eddDate && !eddObj) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date (YYYY-MM-DD).",
            400,
            { eddDate: ["Enter a valid calendar date (YYYY-MM-DD)."] },
          );
        }

        const eventDate = lmpObj ?? eddObj;
        if (!eventDate) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter at least an LMP date or an expected due date.",
            400,
            { lmpDate: ["Enter an LMP date, an expected due date, or both."] },
          );
        }

        if (target.pregnancyDatingEntry.isCurrent) {
          await tx.pregnancyDatingEntry.update({
            where: { id: target.pregnancyDatingEntry.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.PREGNANCY_DATING,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate,
          },
        });

        await tx.pregnancyDatingEntry.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.pregnancyDatingEntry.pregnancyId,
            lmpDate: lmpObj,
            eddDate: eddObj,
            isCurrent: true,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.ANC_CONTACT) {
        if (!target.ancContact) {
          throw new DomainHttpError("NOT_FOUND", "ANC entry not found.", 404);
        }
        const parsed = ancPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const contactDateObj = parseIsoDateOnly(d.contactDate);
        if (!contactDateObj) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date (YYYY-MM-DD).",
            400,
            { contactDate: ["Enter a valid calendar date (YYYY-MM-DD)."] },
          );
        }
        const nextVisitObj = d.nextVisitDate
          ? parseIsoDateOnly(d.nextVisitDate)
          : null;
        if (d.nextVisitDate && (!nextVisitObj || d.nextVisitDate < d.contactDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Next visit date must be a valid date on or after the contact date.",
            400,
            { nextVisitDate: ["Enter a valid date on or after the contact date."] },
          );
        }

        const hasQ1 = d.phq2Q1 !== null && d.phq2Q1 !== undefined;
        const hasQ2 = d.phq2Q2 !== null && d.phq2Q2 !== undefined;
        if (hasQ1 !== hasQ2) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please answer both PHQ-2 questions or leave both blank.",
            400,
            {
              [hasQ1 ? "phq2Q2" : "phq2Q1"]: [
                "Please answer both PHQ-2 questions.",
              ],
            },
          );
        }

        const phq2Result = computePhq2Score(d.phq2Q1, d.phq2Q2);
        const urinalysisFindingsValue =
          d.urinalysisDone === false ? null : (d.urinalysisFindings ?? null);

        if (target.ancContact.isCurrent) {
          await tx.ancContact.update({
            where: { id: target.ancContact.id },
            data: { isCurrent: false },
          });
        }

        const conflicting = await tx.ancContact.findFirst({
          where: {
            pregnancyId: target.ancContact.pregnancyId,
            origin: RecordOrigin.CLINIC_RECORDED,
            contactNumber: d.contactNumber,
            isCurrent: true,
          },
          select: { id: true },
        });
        if (conflicting) {
          throw new DomainHttpError(
            "DUPLICATE_ANC_CONTACT",
            `Clinic-recorded ANC contact ${d.contactNumber} already exists.`,
            409,
          );
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.ANC_CONTACT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: contactDateObj,
          },
        });

        await tx.ancContact.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.ancContact.pregnancyId,
            origin: RecordOrigin.CLINIC_RECORDED,
            contactNumber: d.contactNumber,
            contactDate: contactDateObj,
            isCurrent: true,
            recordedGestation: d.recordedGestation ?? null,
            weightKg: d.weightKg ?? null,
            bpSystolic: d.bpSystolic ?? null,
            bpDiastolic: d.bpDiastolic ?? null,
            hbGDl: d.hbGDl ?? null,
            muacCm: d.muacCm ?? null,
            fundalHeightCm: d.fundalHeightCm ?? null,
            presentation: d.presentation ?? null,
            lie: d.lie ?? null,
            fetalHeartRate: d.fetalHeartRate ?? null,
            fetalMovement: d.fetalMovement ?? null,
            nextVisitDate: nextVisitObj,
            urinalysisDone: d.urinalysisDone ?? null,
            urinalysisFindings: urinalysisFindingsValue
              ? (urinalysisFindingsValue as Prisma.InputJsonValue)
              : Prisma.DbNull,
            pallorPresent: d.pallorPresent ?? null,
            opocusDone: d.opocusDone ?? null,
            phq2Q1: d.phq2Q1 ?? null,
            phq2Q2: d.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            dangerSigns: d.dangerSigns
              ? (d.dangerSigns as Prisma.InputJsonValue)
              : Prisma.DbNull,
            dangerSignsAction: d.dangerSignsAction ?? null,
            clinicalNotes: d.clinicalNotes ?? null,
            referralNotes: d.referralNotes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.MATERNAL_BOOKING_PROFILE) {
        if (!target.maternalBookingProfile) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Booking profile entry not found.",
            404,
          );
        }
        const parsed = bookingProfilePayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const eventDateObj = d.bookingDate
          ? parseIsoDateOnly(d.bookingDate)
          : target.eventDate;
        if (
          !eventDateObj ||
          (d.bookingDate && isFutureInNairobi(d.bookingDate))
        ) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid booking date not in the future.",
            400,
            { bookingDate: ["Enter a valid booking date not in the future."] },
          );
        }

        const hasQ1 = d.phq2Q1 !== null && d.phq2Q1 !== undefined;
        const hasQ2 = d.phq2Q2 !== null && d.phq2Q2 !== undefined;
        if (hasQ1 !== hasQ2) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please answer both PHQ-2 questions or leave both blank.",
            400,
            {
              [hasQ1 ? "phq2Q2" : "phq2Q1"]: [
                "Please answer both PHQ-2 questions.",
              ],
            },
          );
        }

        const bookingBmi = computeBmi(d.bookingWeightKg, d.bookingHeightCm);
        const phq2Result = computePhq2Score(d.phq2Q1, d.phq2Q2);

        await tx.maternalBookingProfile.updateMany({
          where: {
            pregnancyId: target.maternalBookingProfile.pregnancyId,
            isCurrent: true,
          },
          data: { isCurrent: false },
        });

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.MATERNAL_BOOKING_PROFILE,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: eventDateObj,
          },
        });

        await tx.maternalBookingProfile.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.maternalBookingProfile.pregnancyId,
            isCurrent: true,
            ancNumber: d.ancNumber ?? null,
            pncNumber: d.pncNumber ?? null,
            groupAnc: d.groupAnc ?? null,
            bookingHeightCm: d.bookingHeightCm ?? null,
            bookingWeightKg: d.bookingWeightKg ?? null,
            bookingBmi,
            maritalStatus: d.maritalStatus ?? null,
            county: d.county ?? null,
            subCounty: d.subCounty ?? null,
            ward: d.ward ?? null,
            chuName: d.chuName ?? null,
            educationLevel: d.educationLevel ?? null,
            nextOfKinName: d.nextOfKinName ?? null,
            nextOfKinRelationship: d.nextOfKinRelationship ?? null,
            nextOfKinPhone: d.nextOfKinPhone ?? null,
            surgicalHistory: d.surgicalHistory ?? null,
            hasDiabetes: d.hasDiabetes ?? null,
            hasHypertension: d.hasHypertension ?? null,
            hasBloodTransfusion: d.hasBloodTransfusion ?? null,
            hasTbHistory: d.hasTbHistory ?? null,
            hasMentalIllnessHistory: d.hasMentalIllnessHistory ?? null,
            drugAllergies: d.drugAllergies ?? null,
            otherAllergies: d.otherAllergies ?? null,
            familyMultiplePregnancy: d.familyMultiplePregnancy ?? null,
            familyHistoryOther: d.familyHistoryOther ?? null,
            preconceptionCare: d.preconceptionCare ?? null,
            preconceptionNotes: d.preconceptionNotes ?? null,
            previousPregnancies: d.previousPregnancies
              ? (d.previousPregnancies as Prisma.InputJsonValue)
              : Prisma.DbNull,
            generalExam: d.generalExam ?? null,
            bookingBpSystolic: d.bookingBpSystolic ?? null,
            bookingBpDiastolic: d.bookingBpDiastolic ?? null,
            bookingPulseBpm: d.bookingPulseBpm ?? null,
            cvsExam: d.cvsExam ?? null,
            respiratoryExam: d.respiratoryExam ?? null,
            breastExam: d.breastExam ?? null,
            abdominalExam: d.abdominalExam ?? null,
            genitalExam: d.genitalExam ?? null,
            phq2Q1: d.phq2Q1 ?? null,
            phq2Q2: d.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            phq2Action: d.phq2Action ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.ANTENATAL_INVESTIGATION) {
        if (!target.antenatalInvestigation) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Investigation entry not found.",
            404,
          );
        }
        const parsed = antenatalInvestigationFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const datePerformedObj = parseIsoDateOnly(d.datePerformed);
        if (!datePerformedObj || isFutureInNairobi(d.datePerformed)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            {
              datePerformed: [
                "Enter a valid calendar date not in the future.",
              ],
            },
          );
        }

        if (target.antenatalInvestigation.isCurrent) {
          await tx.antenatalInvestigation.update({
            where: { id: target.antenatalInvestigation.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.ANTENATAL_INVESTIGATION,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: datePerformedObj,
          },
        });

        await tx.antenatalInvestigation.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.antenatalInvestigation.pregnancyId,
            isCurrent: true,
            investigationType: d.investigationType,
            datePerformed: datePerformedObj,
            resultValue: d.resultValue ?? null,
            resultUnit: d.resultUnit ?? null,
            resultStatus: d.resultStatus,
            facilityOrLab: d.facilityOrLab ?? null,
            contactNumber: d.contactNumber ?? null,
            followUpAction: d.followUpAction ?? null,
            notes: d.notes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.OPOCUS_FINDING) {
        if (!target.opocusFinding) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "O-POCUS entry not found.",
            404,
          );
        }
        const parsed = opocusFindingFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const examDateObj = parseIsoDateOnly(d.examDate);
        if (!examDateObj || isFutureInNairobi(d.examDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { examDate: ["Enter a valid calendar date not in the future."] },
          );
        }

        if (target.opocusFinding.isCurrent) {
          await tx.opocusFinding.update({
            where: { id: target.opocusFinding.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.OPOCUS_FINDING,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: examDateObj,
          },
        });

        await tx.opocusFinding.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.opocusFinding.pregnancyId,
            isCurrent: true,
            trimester: d.trimester,
            examDate: examDateObj,
            contactNumber: d.contactNumber ?? null,
            singleFetusNormal: d.singleFetusNormal ?? null,
            fetusCount: d.fetusCount ?? null,
            placentaFundalNormal: d.placentaFundalNormal ?? null,
            placentaLocation: d.placentaLocation ?? null,
            presentationCephalicNormal: d.presentationCephalicNormal ?? null,
            fetalPresentation: d.fetalPresentation ?? null,
            lieLongitudinalNormal: d.lieLongitudinalNormal ?? null,
            fetalLie: d.fetalLie ?? null,
            sdvpNormal: d.sdvpNormal ?? null,
            sdvpCm: d.sdvpCm ?? null,
            fhrNormal: d.fhrNormal ?? null,
            fhrBpm: d.fhrBpm ?? null,
            biometricsCorrelateNormal: d.biometricsCorrelateNormal ?? null,
            followUpCare: d.followUpCare,
            notes: d.notes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.PREVENTIVE_INTERVENTION) {
        if (!target.preventiveIntervention) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Preventive intervention entry not found.",
            404,
          );
        }
        const parsed = preventiveInterventionFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const dateGivenObj = parseIsoDateOnly(d.dateGiven);
        if (!dateGivenObj || isFutureInNairobi(d.dateGiven)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { dateGiven: ["Enter a valid calendar date not in the future."] },
          );
        }
        const nextDueObj = d.nextDueDate
          ? parseIsoDateOnly(d.nextDueDate)
          : null;
        if (d.nextDueDate && (!nextDueObj || d.nextDueDate < d.dateGiven)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Next due date must be a valid date on or after the date given.",
            400,
            {
              nextDueDate: [
                "Next due date must be a valid date on or after the date given.",
              ],
            },
          );
        }

        if (target.preventiveIntervention.isCurrent) {
          await tx.preventiveIntervention.update({
            where: { id: target.preventiveIntervention.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.PREVENTIVE_INTERVENTION,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: dateGivenObj,
          },
        });

        await tx.preventiveIntervention.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.preventiveIntervention.pregnancyId,
            isCurrent: true,
            category: d.category,
            itemName: d.itemName,
            doseNumber: d.doseNumber ?? null,
            contactNumber: d.contactNumber ?? null,
            gestationWeeks: d.gestationWeeks ?? null,
            quantityDispensed: d.quantityDispensed ?? null,
            dosageInstructions: d.dosageInstructions ?? null,
            dateGiven: dateGivenObj,
            nextDueDate: nextDueObj,
            continued: d.continued ?? null,
            adherenceNotes: d.adherenceNotes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.SEROLOGY_FOLLOWUP) {
        if (!target.serologyFollowup) {
          throw new DomainHttpError("NOT_FOUND", "Serology entry not found.", 404);
        }
        const parsed = serologyFollowupFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const testDateObj = parseIsoDateOnly(d.testDate);
        if (!testDateObj || isFutureInNairobi(d.testDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { testDate: ["Enter a valid calendar date not in the future."] },
          );
        }
        const datePosObj = d.dateTestedPositive
          ? parseIsoDateOnly(d.dateTestedPositive)
          : null;
        const dateArtObj = d.dateArtInitiated
          ? parseIsoDateOnly(d.dateArtInitiated)
          : null;
        const vlDateObj = d.viralLoadDate
          ? parseIsoDateOnly(d.viralLoadDate)
          : null;

        if (target.serologyFollowup.isCurrent) {
          await tx.serologyFollowup.update({
            where: { id: target.serologyFollowup.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.SEROLOGY_FOLLOWUP,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: testDateObj,
          },
        });

        await tx.serologyFollowup.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.serologyFollowup.pregnancyId,
            isCurrent: true,
            timepoint: d.timepoint,
            testDate: testDateObj,
            hivResult: d.hivResult ?? null,
            syphilisResult: d.syphilisResult ?? null,
            hepatitisBResult: d.hepatitisBResult ?? null,
            prepEligibilityAssessed: d.prepEligibilityAssessed ?? null,
            dateTestedPositive: datePosObj,
            dateArtInitiated: dateArtObj,
            artRegimen: d.artRegimen ?? null,
            viralLoadStage: d.viralLoadStage ?? null,
            viralLoadDate: vlDateObj,
            viralLoadResult: d.viralLoadResult ?? null,
            infantFeedingCounselled: d.infantFeedingCounselled ?? null,
            exclusiveBfCounselled: d.exclusiveBfCounselled ?? null,
            earlyInitiationCounselled: d.earlyInitiationCounselled ?? null,
            notes: d.notes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.CONFIDENTIAL_IPV_ASSESSMENT) {
        if (!target.confidentialIpvAssessment) {
          throw new DomainHttpError("NOT_FOUND", "IPV assessment entry not found.", 404);
        }
        const parsed = confidentialIpvFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const assessmentDateObj = parseIsoDateOnly(d.assessmentDate);
        if (!assessmentDateObj || isFutureInNairobi(d.assessmentDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { assessmentDate: ["Enter a valid calendar date not in the future."] },
          );
        }

        if (target.confidentialIpvAssessment.isCurrent) {
          await tx.confidentialIpvAssessment.update({
            where: { id: target.confidentialIpvAssessment.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CONFIDENTIAL_IPV_ASSESSMENT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: assessmentDateObj,
          },
        });

        await tx.confidentialIpvAssessment.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.confidentialIpvAssessment.pregnancyId,
            isCurrent: true,
            encounterContext: d.encounterContext,
            contactNumber: d.contactNumber ?? null,
            assessmentDate: assessmentDateObj,
            screeningDone: d.screeningDone,
            disclosureStatus: d.disclosureStatus,
            safetyPlanDiscussed: d.safetyPlanDiscussed ?? null,
            referralOffered: d.referralOffered ?? null,
            referralDetails: d.referralDetails ?? null,
            clinicianNotes: d.clinicianNotes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.DELIVERY_RECORD) {
        if (!target.deliveryRecord) {
          throw new DomainHttpError("NOT_FOUND", "Delivery record not found.", 404);
        }
        const parsed = deliveryRecordFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const deliveryDateObj = parseIsoDateOnly(d.deliveryDate);
        if (!deliveryDateObj || isFutureInNairobi(d.deliveryDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { deliveryDate: ["Enter a valid calendar date not in the future."] },
          );
        }

        if (target.deliveryRecord.isCurrent) {
          await tx.deliveryRecord.update({
            where: { id: target.deliveryRecord.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.DELIVERY_RECORD,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: deliveryDateObj,
          },
        });

        await tx.deliveryRecord.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.deliveryRecord.pregnancyId,
            isCurrent: true,
            deliveryDate: deliveryDateObj,
            deliveryTime: d.deliveryTime ?? null,
            gestationWeeks: d.gestationWeeks ?? null,
            termStatus: d.termStatus ?? null,
            placeOfChildbirth: d.placeOfChildbirth,
            modeOfBirth: d.modeOfBirth,
            maternalCondition: d.maternalCondition ?? null,
            bpSystolic: d.bpSystolic ?? null,
            bpDiastolic: d.bpDiastolic ?? null,
            pulseBpm: d.pulseBpm ?? null,
            temperatureC: d.temperatureC ?? null,
            complications: d.complications
              ? (d.complications as Prisma.InputJsonValue)
              : Prisma.DbNull,
            motherDrugsAdministered: d.motherDrugsAdministered
              ? (d.motherDrugsAdministered as Prisma.InputJsonValue)
              : Prisma.DbNull,
            motherOtherDrugs: d.motherOtherDrugs ?? null,
            postpartumFpGiven: d.postpartumFpGiven ?? null,
            conductedByCadre: d.conductedByCadre ?? null,
            skinToSkinImmediate: d.skinToSkinImmediate ?? null,
            breastfeedingWithin1Hr: d.breastfeedingWithin1Hr ?? null,
            apgar1Min: d.apgar1Min ?? null,
            apgar5Min: d.apgar5Min ?? null,
            apgar10Min: d.apgar10Min ?? null,
            resuscitationDone: d.resuscitationDone ?? null,
            babyDrugsAdministered: d.babyDrugsAdministered
              ? (d.babyDrugsAdministered as Prisma.InputJsonValue)
              : Prisma.DbNull,
            birthLengthCm: d.birthLengthCm ?? null,
            headCircumferenceCm: d.headCircumferenceCm ?? null,
            delayedBathing24Hr: d.delayedBathing24Hr ?? null,
            notes: d.notes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.MATERNAL_POSTNATAL_VISIT) {
        if (!target.maternalPostnatalVisit) {
          throw new DomainHttpError("NOT_FOUND", "Postnatal visit entry not found.", 404);
        }
        const parsed = maternalPostnatalFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const visitDateObj = parseIsoDateOnly(d.visitDate);
        if (!visitDateObj || isFutureInNairobi(d.visitDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { visitDate: ["Enter a valid calendar date not in the future."] },
          );
        }
        const nextVisitObj = d.nextVisitDate
          ? parseIsoDateOnly(d.nextVisitDate)
          : null;
        if (d.nextVisitDate && (!nextVisitObj || d.nextVisitDate < d.visitDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Next visit date must be on or after the visit date.",
            400,
            { nextVisitDate: ["Next visit date must be on or after the visit date."] },
          );
        }
        const hasQ1 = d.phq2Q1 !== null && d.phq2Q1 !== undefined;
        const hasQ2 = d.phq2Q2 !== null && d.phq2Q2 !== undefined;
        if (hasQ1 !== hasQ2) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please answer both PHQ-2 questions or leave both blank.",
            400,
            { [hasQ1 ? "phq2Q2" : "phq2Q1"]: ["Please answer both PHQ-2 questions."] },
          );
        }
        const phq2Result = computePhq2Score(d.phq2Q1, d.phq2Q2);

        if (target.maternalPostnatalVisit.isCurrent) {
          await tx.maternalPostnatalVisit.update({
            where: { id: target.maternalPostnatalVisit.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.MATERNAL_POSTNATAL_VISIT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: visitDateObj,
          },
        });

        await tx.maternalPostnatalVisit.create({
          data: {
            entryId: newEntry.id,
            pregnancyId: target.maternalPostnatalVisit.pregnancyId,
            isCurrent: true,
            visitTiming: d.visitTiming,
            visitDate: visitDateObj,
            bpSystolic: d.bpSystolic ?? null,
            bpDiastolic: d.bpDiastolic ?? null,
            temperatureC: d.temperatureC ?? null,
            pulseBpm: d.pulseBpm ?? null,
            respiratoryRate: d.respiratoryRate ?? null,
            generalCondition: d.generalCondition ?? null,
            breastExam: d.breastExam ?? null,
            csWoundStatus: d.csWoundStatus ?? null,
            sutureLineStatus: d.sutureLineStatus ?? null,
            uterineInvolution: d.uterineInvolution ?? null,
            pelvicExam: d.pelvicExam ?? null,
            episiotomyOrTear: d.episiotomyOrTear ?? null,
            fistulaScreened: d.fistulaScreened ?? null,
            fistulaResult: d.fistulaResult ?? null,
            lochiaNotes: d.lochiaNotes ?? null,
            haemoglobinGdl: d.haemoglobinGdl ?? null,
            fpCounselled: d.fpCounselled ?? null,
            fpMethod: d.fpMethod ?? null,
            cervicalCancerScreened: d.cervicalCancerScreened ?? null,
            cervicalScreeningMethod: d.cervicalScreeningMethod ?? null,
            cervicalScreeningResult: d.cervicalScreeningResult ?? null,
            breastCancerExamResult: d.breastCancerExamResult ?? null,
            groupPncEnrolled: d.groupPncEnrolled ?? null,
            phq2Q1: d.phq2Q1 ?? null,
            phq2Q2: d.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            clinicalNotes: d.clinicalNotes ?? null,
            nextVisitDate: nextVisitObj,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.EXPOSED_INFANT_EID) {
        if (!target.exposedInfantEid) {
          throw new DomainHttpError("NOT_FOUND", "EID entry not found.", 404);
        }
        const parsed = exposedInfantEidFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const sampleDateObj = parseIsoDateOnly(d.sampleDate);
        if (!sampleDateObj || isFutureInNairobi(d.sampleDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { sampleDate: ["Enter a valid calendar date not in the future."] },
          );
        }

        if (target.exposedInfantEid.isCurrent) {
          await tx.exposedInfantEid.update({
            where: { id: target.exposedInfantEid.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.EXPOSED_INFANT_EID,
            targetType: GrantTargetType.CHILD,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: sampleDateObj,
          },
        });

        await tx.exposedInfantEid.create({
          data: {
            entryId: newEntry.id,
            childId: target.exposedInfantEid.childId,
            isCurrent: true,
            testMilestone: d.testMilestone,
            sampleDate: sampleDateObj,
            result: d.result,
            riskCategory: d.riskCategory ?? null,
            arvProphylaxisRegimen: d.arvProphylaxisRegimen ?? null,
            ctxProphylaxisStarted: d.ctxProphylaxisStarted ?? null,
            hepBBirthDoseGiven: d.hepBBirthDoseGiven ?? null,
            hepBImmunoglobulinGiven: d.hepBImmunoglobulinGiven ?? null,
            notes: d.notes ?? null,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.CHILD_POSTNATAL_VISIT) {
        if (!target.childPostnatalVisit) {
          throw new DomainHttpError("NOT_FOUND", "Child postnatal visit not found.", 404);
        }
        const parsed = childPostnatalFieldsSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const visitDateObj = parseIsoDateOnly(d.visitDate);
        if (!visitDateObj || isFutureInNairobi(d.visitDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid calendar date not in the future.",
            400,
            { visitDate: ["Enter a valid calendar date not in the future."] },
          );
        }
        const nextVisitObj = d.nextVisitDate
          ? parseIsoDateOnly(d.nextVisitDate)
          : null;
        if (d.nextVisitDate && (!nextVisitObj || d.nextVisitDate < d.visitDate)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Next visit date must be on or after the visit date.",
            400,
            { nextVisitDate: ["Next visit date must be on or after the visit date."] },
          );
        }

        if (target.childPostnatalVisit.isCurrent) {
          await tx.childPostnatalVisit.update({
            where: { id: target.childPostnatalVisit.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CHILD_POSTNATAL_VISIT,
            targetType: GrantTargetType.CHILD,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: visitDateObj,
          },
        });

        await tx.childPostnatalVisit.create({
          data: {
            entryId: newEntry.id,
            childId: target.childPostnatalVisit.childId,
            isCurrent: true,
            visitTiming: d.visitTiming,
            visitDate: visitDateObj,
            generalCondition: d.generalCondition ?? null,
            temperatureC: d.temperatureC ?? null,
            respiratoryRate: d.respiratoryRate ?? null,
            oxygenSaturationPct: d.oxygenSaturationPct ?? null,
            pallorPresent: d.pallorPresent ?? null,
            jaundicePresent: d.jaundicePresent ?? null,
            dehydrationPresent: d.dehydrationPresent ?? null,
            wetDiapersPerDay: d.wetDiapersPerDay ?? null,
            exclusiveBreastfeeding: d.exclusiveBreastfeeding ?? null,
            bfPositioningCorrect: d.bfPositioningCorrect ?? null,
            bfAttachmentGood: d.bfAttachmentGood ?? null,
            unableToBreastfeed: d.unableToBreastfeed ?? null,
            otherFeedsBefore6Mo: d.otherFeedsBefore6Mo ?? null,
            umbilicalCordStatus: d.umbilicalCordStatus ?? null,
            sleepProblems: d.sleepProblems ?? null,
            irritable: d.irritable ?? null,
            lethargy: d.lethargy ?? null,
            immunizationStarted: d.immunizationStarted ?? null,
            pretermSupplements: d.pretermSupplements
              ? (d.pretermSupplements as Prisma.InputJsonValue)
              : Prisma.DbNull,
            sickleCellScreening: d.sickleCellScreening ?? null,
            clinicalNotes: d.clinicalNotes ?? null,
            nextVisitDate: nextVisitObj,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.BIRTH_REPORT) {
        if (!target.birthReport) {
          throw new DomainHttpError("NOT_FOUND", "Birth report not found.", 404);
        }
        const parsed = birthPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const birthDateObj = parseIsoDateOnly(d.birthDate);
        if (!birthDateObj) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid birth date (YYYY-MM-DD).",
            400,
            { birthDate: ["Enter a valid birth date (YYYY-MM-DD)."] },
          );
        }

        if (target.birthReport.isCurrent) {
          await tx.birthReport.update({
            where: { id: target.birthReport.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.BIRTH_REPORT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: birthDateObj,
          },
        });

        const outcomeEnum =
          d.outcome === "LIVE_BIRTH"
            ? BirthOutcome.LIVE_BIRTH
            : BirthOutcome.STILLBIRTH;

        await tx.birthReport.create({
          data: {
            entryId: newEntry.id,
            birthEventId: target.birthReport.birthEventId,
            newbornOutcomeId: target.birthReport.newbornOutcomeId,
            birthDate: birthDateObj,
            birthTime: d.birthTime,
            modeOfBirth: d.modeOfBirth,
            outcome: outcomeEnum,
            placeOfBirth: d.placeOfBirth,
            isCurrent: true,
          },
        });

        // Re-evaluate outcome agreement for ON_HOLD -> PENDING or WITHDRAWN
        const currentOutcomeReports = await tx.birthReport.findMany({
          where: {
            newbornOutcomeId: target.birthReport.newbornOutcomeId,
            isCurrent: true,
          },
          select: { outcome: true },
        });
        const distinctOutcomes = new Set(
          currentOutcomeReports.map((r) => r.outcome),
        );
        const hasDisagreement =
          currentOutcomeReports.length >= 2 &&
          distinctOutcomes.has(BirthOutcome.LIVE_BIRTH) &&
          distinctOutcomes.has(BirthOutcome.STILLBIRTH);

        const proposal = await tx.childProfileProposal.findUnique({
          where: { newbornOutcomeId: target.birthReport.newbornOutcomeId },
        });

        if (proposal) {
          if (hasDisagreement && proposal.state === ProposalState.PENDING) {
            await tx.childProfileProposal.update({
              where: { id: proposal.id },
              data: { state: ProposalState.ON_HOLD },
            });
          } else if (
            !hasDisagreement &&
            proposal.state === ProposalState.ON_HOLD
          ) {
            if (distinctOutcomes.has(BirthOutcome.LIVE_BIRTH)) {
              await tx.childProfileProposal.update({
                where: { id: proposal.id },
                data: { state: ProposalState.PENDING },
              });
            } else if (distinctOutcomes.has(BirthOutcome.STILLBIRTH)) {
              await tx.childProfileProposal.update({
                where: { id: proposal.id },
                data: { state: ProposalState.WITHDRAWN },
              });
            }
          }
        }

        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.IMMUNIZATION) {
        if (!target.immunizationAdministration) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Immunization entry not found.",
            404,
          );
        }
        const parsed = immunizationPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const child = await tx.childProfile.findUnique({
          where: { id: target.immunizationAdministration.childId },
          include: { profileEntries: { where: { isCurrent: true }, take: 1 } },
        });
        const dobIso = child?.profileEntries[0]
          ? formatDateOnly(child.profileEntries[0].dateOfBirth)
          : null;
        const dateGivenObj = parseIsoDateOnly(d.dateGiven);
        if (
          !dateGivenObj ||
          isFutureInNairobi(d.dateGiven) ||
          (dobIso &&
            (d.dateGiven < dobIso ||
              isOnOrAfterSixthBirthday(d.dateGiven, dobIso)))
        ) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid immunization date between the child's birth and 6th birthday.",
            400,
            {
              dateGiven: [
                "Enter a valid date between the child's birth and 6th birthday.",
              ],
            },
          );
        }
        const nextVisitObj = d.nextVisitDate
          ? parseIsoDateOnly(d.nextVisitDate)
          : null;
        if (d.nextVisitDate && (!nextVisitObj || d.nextVisitDate < d.dateGiven)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Next visit date cannot be before the date given.",
            400,
            { nextVisitDate: ["Next visit date cannot be before the date given."] },
          );
        }

        if (target.immunizationAdministration.isCurrent) {
          await tx.immunizationAdministration.update({
            where: { id: target.immunizationAdministration.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.IMMUNIZATION,
            targetType: GrantTargetType.CHILD,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: dateGivenObj,
          },
        });

        await tx.immunizationAdministration.create({
          data: {
            entryId: newEntry.id,
            childId: target.immunizationAdministration.childId,
            antigen: ANTIGEN_MAP[d.antigen],
            doseLabel: d.doseLabel,
            dateGiven: dateGivenObj,
            nextVisitDate: nextVisitObj,
            isCurrent: true,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.GROWTH_MEASUREMENT) {
        if (!target.growthMeasurement) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Growth measurement entry not found.",
            404,
          );
        }
        const parsed = growthPayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        if (
          (d.weightKg === null || d.weightKg === undefined) &&
          (d.lengthHeightCm === null || d.lengthHeightCm === undefined)
        ) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter weight, length/height, or both.",
            400,
            { weightKg: ["Enter weight, length/height, or both."] },
          );
        }
        const child = await tx.childProfile.findUnique({
          where: { id: target.growthMeasurement.childId },
          include: { profileEntries: { where: { isCurrent: true }, take: 1 } },
        });
        const dobIso = child?.profileEntries[0]
          ? formatDateOnly(child.profileEntries[0].dateOfBirth)
          : null;
        const measuredDateObj = parseIsoDateOnly(d.measuredDate);
        if (
          !measuredDateObj ||
          isFutureInNairobi(d.measuredDate) ||
          (dobIso &&
            (d.measuredDate < dobIso ||
              isOnOrAfterSixthBirthday(d.measuredDate, dobIso)))
        ) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Enter a valid measurement date between the child's birth and 6th birthday.",
            400,
            {
              measuredDate: [
                "Enter a valid date between the child's birth and 6th birthday.",
              ],
            },
          );
        }

        if (target.growthMeasurement.isCurrent) {
          await tx.growthMeasurement.update({
            where: { id: target.growthMeasurement.id },
            data: { isCurrent: false },
          });
        }

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.GROWTH_MEASUREMENT,
            targetType: GrantTargetType.CHILD,
            targetId: target.targetId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: measuredDateObj,
          },
        });

        await tx.growthMeasurement.create({
          data: {
            entryId: newEntry.id,
            childId: target.growthMeasurement.childId,
            measuredDate: measuredDateObj,
            weightKg: d.weightKg ?? null,
            lengthHeightCm: d.lengthHeightCm ?? null,
            isCurrent: true,
          },
        });
        newEntryId = newEntry.id;
      } else if (target.recordType === RecordType.CHILD_LIFECYCLE) {
        if (!target.childLifecycleHistory) {
          throw new DomainHttpError(
            "NOT_FOUND",
            "Child lifecycle entry not found.",
            404,
          );
        }
        const parsed = lifecyclePayloadSchema.safeParse(payload);
        if (!parsed.success) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Please check the highlighted fields.",
            400,
            zodFieldErrors(parsed.error),
          );
        }
        const d = parsed.data;
        const childId = target.childLifecycleHistory.childId;
        const child = await tx.childProfile.findUnique({
          where: { id: childId },
          include: { profileEntries: { where: { isCurrent: true }, take: 1 } },
        });
        const dobIso = child?.profileEntries[0]
          ? formatDateOnly(child.profileEntries[0].dateOfBirth)
          : null;
        const effectiveDateObj = parseIsoDateOnly(d.effectiveDate);
        if (!effectiveDateObj || (dobIso && d.effectiveDate < dobIso)) {
          throw new DomainHttpError(
            "VALIDATION_ERROR",
            "Effective date cannot be before the child's date of birth.",
            400,
            {
              effectiveDate: [
                "Effective date cannot be before the child's date of birth.",
              ],
            },
          );
        }

        await tx.childLifecycleHistory.updateMany({
          where: { childId, isCurrent: true },
          data: { isCurrent: false },
        });

        const nextState =
          d.state === "DECEASED" ? ChildState.DECEASED : ChildState.ACTIVE;

        const newEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CHILD_LIFECYCLE,
            targetType: GrantTargetType.CHILD,
            targetId: childId,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            predecessorEntryId: target.id,
            correctionReason,
            eventDate: effectiveDateObj,
          },
        });

        await tx.childLifecycleHistory.create({
          data: {
            childId,
            entryId: newEntry.id,
            state: nextState,
            effectiveDate: effectiveDateObj,
            isCurrent: true,
          },
        });

        await tx.childProfile.update({
          where: { id: childId },
          data: { currentState: nextState },
        });

        // If correcting to DECEASED, cancel PLANNED child reminders.
        // If correcting DECEASED back to ACTIVE, do NOT restore cancelled reminders.
        if (nextState === ChildState.DECEASED) {
          await tx.reminderPlan.updateMany({
            where: {
              targetType: GrantTargetType.CHILD,
              targetId: childId,
              state: ReminderPlanState.PLANNED,
            },
            data: { state: ReminderPlanState.CANCELLED },
          });
        }

        newEntryId = newEntry.id;
      } else {
        throw new DomainHttpError(
          "UNSUPPORTED_RECORD_TYPE",
          "This entry type cannot be corrected via this endpoint.",
          400,
        );
      }

      if (correctionRequestId) {
        await tx.correctionRequest.update({
          where: { id: correctionRequestId },
          data: {
            status: CorrectionRequestState.CORRECTED,
            linkedCorrectionEntryId: newEntryId,
            resolvedByStaffId: staffId,
            resolvedAt: now,
          },
        });
      }

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_ENTRY_CORRECT",
          targetType: target.recordType,
          targetId: newEntryId,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      // Verification NEVER transfers to a linked correction
      return {
        entryId: newEntryId,
        predecessorEntryId: target.id,
        recordType: target.recordType,
        origin: RecordOrigin.CLINIC_RECORDED,
        verificationStatus: "UNVERIFIED" as const,
        correctionRequestId: correctionRequestId ?? null,
      };
    });

    return jsonOk(result, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof DomainHttpError) {
      return jsonError(
        error.code,
        error.message,
        error.status,
        error.fieldErrors,
      );
    }
    if (error instanceof AuditWriteError) {
      return jsonError(
        "AUDIT_WRITE_FAILED",
        "Nothing was saved. Please try again.",
        500,
      );
    }
    throw error;
  }
}
