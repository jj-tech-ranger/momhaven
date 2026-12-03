import { z } from "zod";
import {
  AuditOutcome,
  BirthOutcome,
  ChildSex,
  ChildState,
  GrantTargetType,
  PregnancyState,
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
  parseStoredDangerSigns,
  parseStoredPreviousPregnancies,
  parseStoredUrinalysisFindings,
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
  computeEffectiveChildState,
  computeElapsedAge,
  isOnOrAfterSixthBirthday,
} from "@/lib/child";
import { assertActiveClinicGrant } from "@/lib/clinic-access";
import { systemClock, todayInNairobi } from "@/lib/clock";
import {
  formatDateOnly,
  isFutureInNairobi,
  parseIsoDateOnly,
} from "@/lib/pregnancy";
import {
  childPostnatalFieldsSchema,
  confidentialIpvFieldsSchema,
  deliveryRecordFieldsSchema,
  exposedInfantEidFieldsSchema,
  maternalPostnatalFieldsSchema,
  parseBabyDeliveryDrugs,
  parseDeliveryComplications,
  parseMotherDeliveryDrugs,
  parsePretermSupplements,
  serologyFollowupFieldsSchema,
} from "@/lib/phase3-handbook";
import { prisma } from "@/lib/prisma";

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

const pregnancyDatingPayloadSchema = z.object({
  recordType: z.literal("PREGNANCY_DATING"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
  lmpDate: optionalDateString,
  eddDate: optionalDateString,
});

const maternalBookingProfilePayloadSchema =
  maternalBookingProfileFieldsSchema.extend({
    recordType: z.literal("MATERNAL_BOOKING_PROFILE"),
    pregnancyId: z.string().uuid("Invalid pregnancy ID."),
    bookingDate: optionalDateString,
  });

const antenatalInvestigationPayloadSchema =
  antenatalInvestigationFieldsSchema.extend({
    recordType: z.literal("ANTENATAL_INVESTIGATION"),
    pregnancyId: z.string().uuid("Invalid pregnancy ID."),
  });

const opocusFindingPayloadSchema = opocusFindingFieldsSchema.extend({
  recordType: z.literal("OPOCUS_FINDING"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
});

const preventiveInterventionPayloadSchema =
  preventiveInterventionFieldsSchema.extend({
    recordType: z.literal("PREVENTIVE_INTERVENTION"),
    pregnancyId: z.string().uuid("Invalid pregnancy ID."),
  });

const serologyFollowupPayloadSchema = serologyFollowupFieldsSchema.extend({
  recordType: z.literal("SEROLOGY_FOLLOWUP"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
});

const confidentialIpvPayloadSchema = confidentialIpvFieldsSchema.extend({
  recordType: z.literal("CONFIDENTIAL_IPV_ASSESSMENT"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
});

const deliveryRecordPayloadSchema = deliveryRecordFieldsSchema.extend({
  recordType: z.literal("DELIVERY_RECORD"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
});

const maternalPostnatalPayloadSchema = maternalPostnatalFieldsSchema.extend({
  recordType: z.literal("MATERNAL_POSTNATAL_VISIT"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
});

const exposedInfantEidPayloadSchema = exposedInfantEidFieldsSchema.extend({
  recordType: z.literal("EXPOSED_INFANT_EID"),
  childId: z.string().uuid("Invalid child ID."),
});

const childPostnatalPayloadSchema = childPostnatalFieldsSchema.extend({
  recordType: z.literal("CHILD_POSTNATAL_VISIT"),
  childId: z.string().uuid("Invalid child ID."),
});

const ancContactPayloadSchema = z.object({
  recordType: z.literal("ANC_CONTACT"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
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

const birthNewbornSchema = z.object({
  existingOutcomeId: z.string().uuid().optional(),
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
  provisionalName: optionalShortText(120),
  sex: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]).default("UNSPECIFIED"),
});

const birthReportPayloadSchema = z.object({
  recordType: z.literal("BIRTH_REPORT"),
  pregnancyId: z.string().uuid("Invalid pregnancy ID."),
  placeOfBirth: z.string().trim().min(1).max(200),
  newborns: z.array(birthNewbornSchema).min(1).max(6),
});

const immunizationPayloadSchema = z.object({
  recordType: z.literal("IMMUNIZATION"),
  childId: z.string().uuid("Invalid child ID."),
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
  recordType: z.literal("GROWTH_MEASUREMENT"),
  childId: z.string().uuid("Invalid child ID."),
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

const childLifecyclePayloadSchema = z.object({
  recordType: z.literal("CHILD_LIFECYCLE"),
  childId: z.string().uuid("Invalid child ID."),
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

const clinicEntrySchema = z.discriminatedUnion("recordType", [
  maternalBookingProfilePayloadSchema,
  pregnancyDatingPayloadSchema,
  ancContactPayloadSchema,
  antenatalInvestigationPayloadSchema,
  opocusFindingPayloadSchema,
  preventiveInterventionPayloadSchema,
  serologyFollowupPayloadSchema,
  confidentialIpvPayloadSchema,
  deliveryRecordPayloadSchema,
  maternalPostnatalPayloadSchema,
  exposedInfantEidPayloadSchema,
  childPostnatalPayloadSchema,
  birthReportPayloadSchema,
  immunizationPayloadSchema,
  growthPayloadSchema,
  childLifecyclePayloadSchema,
]);

class DomainConflictError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number = 409,
    public readonly fieldErrors?: Record<string, string[]>,
  ) {
    super(message);
  }
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  // Strictly HEALTHCARE_WORKER only (403 for CLINIC_ACCOUNT_HOLDER and MOTHER)
  const auth = await requireAuth(request, [UserRole.HEALTHCARE_WORKER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  const staffId = auth.user.staffId;
  if (!clinicId || !staffId) {
    return jsonError("FORBIDDEN", "You do not have access to this.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = clinicEntrySchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const data = parsed.data;
  const faultHeader = request.headers.get("x-test-fault-secret");
  const targetType =
    data.recordType === "MATERNAL_BOOKING_PROFILE" ||
    data.recordType === "PREGNANCY_DATING" ||
    data.recordType === "ANC_CONTACT" ||
    data.recordType === "ANTENATAL_INVESTIGATION" ||
    data.recordType === "OPOCUS_FINDING" ||
    data.recordType === "PREVENTIVE_INTERVENTION" ||
    data.recordType === "SEROLOGY_FOLLOWUP" ||
    data.recordType === "CONFIDENTIAL_IPV_ASSESSMENT" ||
    data.recordType === "DELIVERY_RECORD" ||
    data.recordType === "MATERNAL_POSTNATAL_VISIT" ||
    data.recordType === "BIRTH_REPORT"
      ? GrantTargetType.PREGNANCY
      : GrantTargetType.CHILD;
  const targetId =
    data.recordType === "MATERNAL_BOOKING_PROFILE" ||
    data.recordType === "PREGNANCY_DATING" ||
    data.recordType === "ANC_CONTACT" ||
    data.recordType === "ANTENATAL_INVESTIGATION" ||
    data.recordType === "OPOCUS_FINDING" ||
    data.recordType === "PREVENTIVE_INTERVENTION" ||
    data.recordType === "SEROLOGY_FOLLOWUP" ||
    data.recordType === "CONFIDENTIAL_IPV_ASSESSMENT" ||
    data.recordType === "DELIVERY_RECORD" ||
    data.recordType === "MATERNAL_POSTNATAL_VISIT" ||
    data.recordType === "BIRTH_REPORT"
      ? data.pregnancyId
      : data.childId;

  const grant = await assertActiveClinicGrant({
    clinicId,
    targetType,
    targetId,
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
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: data.recordType,
            targetId,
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

  const now = systemClock.now();

  try {
    if (data.recordType === "PREGNANCY_DATING") {
      if (!data.lmpDate && !data.eddDate) {
        return jsonError(
          "VALIDATION_ERROR",
          "Enter at least an LMP date or an expected due date.",
          400,
          { lmpDate: ["Enter an LMP date, an expected due date, or both."] },
        );
      }

      const lmpObj = data.lmpDate ? parseIsoDateOnly(data.lmpDate) : null;
      const eddObj = data.eddDate ? parseIsoDateOnly(data.eddDate) : null;

      if (data.lmpDate && !lmpObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          lmpDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }
      if (data.lmpDate && isFutureInNairobi(data.lmpDate)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          lmpDate: ["LMP date cannot be in the future."],
        });
      }
      if (data.eddDate && !eddObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          eddDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }

      const eventDate = lmpObj ?? eddObj;
      if (!eventDate) {
        return jsonError(
          "VALIDATION_ERROR",
          "Enter at least an LMP date or an expected due date.",
          400,
          { lmpDate: ["Enter an LMP date, an expected due date, or both."] },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "Dating entries can only be added to an active pregnancy.",
            409,
          );
        }

        await tx.pregnancyDatingEntry.updateMany({
          where: {
            pregnancyId: pregnancy.id,
            isCurrent: true,
          },
          data: {
            isCurrent: false,
          },
        });

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.PREGNANCY_DATING,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate,
          },
        });

        const dating = await tx.pregnancyDatingEntry.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            lmpDate: lmpObj,
            eddDate: eddObj,
            isCurrent: true,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.PREGNANCY_DATING,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.PREGNANCY_DATING,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          datingEntry: {
            id: dating.id,
            lmpDate: dating.lmpDate ? formatDateOnly(dating.lmpDate) : null,
            eddDate: dating.eddDate ? formatDateOnly(dating.eddDate) : null,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "MATERNAL_BOOKING_PROFILE") {
      const bookingDateIso = data.bookingDate ?? todayInNairobi();
      const bookingDateObj = parseIsoDateOnly(bookingDateIso);
      if (!bookingDateObj || isFutureInNairobi(bookingDateIso)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          {
            bookingDate: ["Enter a valid booking date not in the future."],
          },
        );
      }

      const hasQ1 = data.phq2Q1 !== null && data.phq2Q1 !== undefined;
      const hasQ2 = data.phq2Q2 !== null && data.phq2Q2 !== undefined;
      if (hasQ1 !== hasQ2) {
        return jsonError(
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

      const bookingBmi = computeBmi(data.bookingWeightKg, data.bookingHeightCm);
      const phq2Result = computePhq2Score(data.phq2Q1, data.phq2Q2);

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "Booking profiles can only be added to an active pregnancy.",
            409,
          );
        }

        await tx.maternalBookingProfile.updateMany({
          where: { pregnancyId: pregnancy.id, isCurrent: true },
          data: { isCurrent: false },
        });

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.MATERNAL_BOOKING_PROFILE,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: bookingDateObj,
          },
        });

        const profile = await tx.maternalBookingProfile.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            ancNumber: data.ancNumber ?? null,
            pncNumber: data.pncNumber ?? null,
            groupAnc: data.groupAnc ?? null,
            bookingHeightCm: data.bookingHeightCm ?? null,
            bookingWeightKg: data.bookingWeightKg ?? null,
            bookingBmi,
            maritalStatus: data.maritalStatus ?? null,
            county: data.county ?? null,
            subCounty: data.subCounty ?? null,
            ward: data.ward ?? null,
            chuName: data.chuName ?? null,
            educationLevel: data.educationLevel ?? null,
            nextOfKinName: data.nextOfKinName ?? null,
            nextOfKinRelationship: data.nextOfKinRelationship ?? null,
            nextOfKinPhone: data.nextOfKinPhone ?? null,
            surgicalHistory: data.surgicalHistory ?? null,
            hasDiabetes: data.hasDiabetes ?? null,
            hasHypertension: data.hasHypertension ?? null,
            hasBloodTransfusion: data.hasBloodTransfusion ?? null,
            hasTbHistory: data.hasTbHistory ?? null,
            hasMentalIllnessHistory: data.hasMentalIllnessHistory ?? null,
            drugAllergies: data.drugAllergies ?? null,
            otherAllergies: data.otherAllergies ?? null,
            familyMultiplePregnancy: data.familyMultiplePregnancy ?? null,
            familyHistoryOther: data.familyHistoryOther ?? null,
            preconceptionCare: data.preconceptionCare ?? null,
            preconceptionNotes: data.preconceptionNotes ?? null,
            previousPregnancies: data.previousPregnancies
              ? (data.previousPregnancies as Prisma.InputJsonValue)
              : Prisma.DbNull,
            generalExam: data.generalExam ?? null,
            bookingBpSystolic: data.bookingBpSystolic ?? null,
            bookingBpDiastolic: data.bookingBpDiastolic ?? null,
            bookingPulseBpm: data.bookingPulseBpm ?? null,
            cvsExam: data.cvsExam ?? null,
            respiratoryExam: data.respiratoryExam ?? null,
            breastExam: data.breastExam ?? null,
            abdominalExam: data.abdominalExam ?? null,
            genitalExam: data.genitalExam ?? null,
            phq2Q1: data.phq2Q1 ?? null,
            phq2Q2: data.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            phq2Action: data.phq2Action ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.MATERNAL_BOOKING_PROFILE,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.MATERNAL_BOOKING_PROFILE,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          maternalBookingProfile: {
            id: profile.id,
            entryId: profile.entryId,
            pregnancyId: profile.pregnancyId,
            isCurrent: profile.isCurrent,
            ancNumber: profile.ancNumber,
            pncNumber: profile.pncNumber,
            groupAnc: profile.groupAnc,
            bookingHeightCm:
              profile.bookingHeightCm !== null
                ? Number(profile.bookingHeightCm)
                : null,
            bookingWeightKg:
              profile.bookingWeightKg !== null
                ? Number(profile.bookingWeightKg)
                : null,
            bookingBmi:
              profile.bookingBmi !== null ? Number(profile.bookingBmi) : null,
            maritalStatus: profile.maritalStatus,
            county: profile.county,
            subCounty: profile.subCounty,
            ward: profile.ward,
            chuName: profile.chuName,
            educationLevel: profile.educationLevel,
            nextOfKinName: profile.nextOfKinName,
            nextOfKinRelationship: profile.nextOfKinRelationship,
            nextOfKinPhone: profile.nextOfKinPhone,
            surgicalHistory: profile.surgicalHistory,
            hasDiabetes: profile.hasDiabetes,
            hasHypertension: profile.hasHypertension,
            hasBloodTransfusion: profile.hasBloodTransfusion,
            hasTbHistory: profile.hasTbHistory,
            hasMentalIllnessHistory: profile.hasMentalIllnessHistory,
            drugAllergies: profile.drugAllergies,
            otherAllergies: profile.otherAllergies,
            familyMultiplePregnancy: profile.familyMultiplePregnancy,
            familyHistoryOther: profile.familyHistoryOther,
            preconceptionCare: profile.preconceptionCare,
            preconceptionNotes: profile.preconceptionNotes,
            previousPregnancies: parseStoredPreviousPregnancies(
              profile.previousPregnancies,
            ),
            generalExam: profile.generalExam,
            bookingBpSystolic: profile.bookingBpSystolic,
            bookingBpDiastolic: profile.bookingBpDiastolic,
            bookingPulseBpm: profile.bookingPulseBpm,
            cvsExam: profile.cvsExam,
            respiratoryExam: profile.respiratoryExam,
            breastExam: profile.breastExam,
            abdominalExam: profile.abdominalExam,
            genitalExam: profile.genitalExam,
            phq2Q1: profile.phq2Q1,
            phq2Q2: profile.phq2Q2,
            phq2Score: profile.phq2Score,
            phq2Action: profile.phq2Action,
            eventDate: formatDateOnly(recordEntry.eventDate),
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "ANC_CONTACT") {
      const contactDateObj = parseIsoDateOnly(data.contactDate);
      if (!contactDateObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          contactDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }

      const nextVisitObj = data.nextVisitDate
        ? parseIsoDateOnly(data.nextVisitDate)
        : null;
      if (data.nextVisitDate && !nextVisitObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }
      if (data.nextVisitDate && data.nextVisitDate < data.contactDate) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Next visit date cannot be before the contact date."],
        });
      }

      const hasQ1 = data.phq2Q1 !== null && data.phq2Q1 !== undefined;
      const hasQ2 = data.phq2Q2 !== null && data.phq2Q2 !== undefined;
      if (hasQ1 !== hasQ2) {
        return jsonError(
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

      const phq2Result = computePhq2Score(data.phq2Q1, data.phq2Q2);
      const urinalysisFindingsValue =
        data.urinalysisDone === false ? null : (data.urinalysisFindings ?? null);

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "ANC visits can only be added to an active pregnancy.",
            409,
          );
        }

        const existingClinicContact = await tx.ancContact.findFirst({
          where: {
            pregnancyId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            contactNumber: data.contactNumber,
            isCurrent: true,
          },
          select: { id: true },
        });

        if (existingClinicContact) {
          throw new DomainConflictError(
            "DUPLICATE_ANC_CONTACT",
            `Clinic-recorded ANC contact ${data.contactNumber} already exists. Apply a linked correction to update it.`,
            409,
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.ANC_CONTACT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: contactDateObj,
          },
        });

        const contact = await tx.ancContact.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            contactNumber: data.contactNumber,
            contactDate: contactDateObj,
            isCurrent: true,
            recordedGestation: data.recordedGestation ?? null,
            weightKg: data.weightKg ?? null,
            bpSystolic: data.bpSystolic ?? null,
            bpDiastolic: data.bpDiastolic ?? null,
            hbGDl: data.hbGDl ?? null,
            muacCm: data.muacCm ?? null,
            fundalHeightCm: data.fundalHeightCm ?? null,
            presentation: data.presentation ?? null,
            lie: data.lie ?? null,
            fetalHeartRate: data.fetalHeartRate ?? null,
            fetalMovement: data.fetalMovement ?? null,
            nextVisitDate: nextVisitObj,
            urinalysisDone: data.urinalysisDone ?? null,
            urinalysisFindings: urinalysisFindingsValue
              ? (urinalysisFindingsValue as Prisma.InputJsonValue)
              : Prisma.DbNull,
            pallorPresent: data.pallorPresent ?? null,
            opocusDone: data.opocusDone ?? null,
            phq2Q1: data.phq2Q1 ?? null,
            phq2Q2: data.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            dangerSigns: data.dangerSigns
              ? (data.dangerSigns as Prisma.InputJsonValue)
              : Prisma.DbNull,
            dangerSignsAction: data.dangerSignsAction ?? null,
            clinicalNotes: data.clinicalNotes ?? null,
            referralNotes: data.referralNotes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.ANC_CONTACT,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        // Strictly no clinical threshold flags, risk scores, or automated alerts
        return {
          entryId: recordEntry.id,
          recordType: RecordType.ANC_CONTACT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          ancContact: {
            id: contact.id,
            contactNumber: contact.contactNumber,
            contactDate: formatDateOnly(contact.contactDate),
            recordedGestation: contact.recordedGestation,
            weightKg:
              contact.weightKg !== null ? Number(contact.weightKg) : null,
            bpSystolic: contact.bpSystolic,
            bpDiastolic: contact.bpDiastolic,
            hbGDl: contact.hbGDl !== null ? Number(contact.hbGDl) : null,
            muacCm: contact.muacCm !== null ? Number(contact.muacCm) : null,
            fundalHeightCm:
              contact.fundalHeightCm !== null
                ? Number(contact.fundalHeightCm)
                : null,
            presentation: contact.presentation,
            lie: contact.lie,
            fetalHeartRate: contact.fetalHeartRate,
            fetalMovement: contact.fetalMovement,
            nextVisitDate: contact.nextVisitDate
              ? formatDateOnly(contact.nextVisitDate)
              : null,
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
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "ANTENATAL_INVESTIGATION") {
      const datePerformedObj = parseIsoDateOnly(data.datePerformed);
      if (!datePerformedObj || isFutureInNairobi(data.datePerformed)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          {
            datePerformed: [
              "Enter a valid calendar date not in the future.",
            ],
          },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "Investigations can only be added to an active pregnancy.",
            409,
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.ANTENATAL_INVESTIGATION,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: datePerformedObj,
          },
        });

        const inv = await tx.antenatalInvestigation.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            investigationType: data.investigationType,
            datePerformed: datePerformedObj,
            resultValue: data.resultValue ?? null,
            resultUnit: data.resultUnit ?? null,
            resultStatus: data.resultStatus,
            facilityOrLab: data.facilityOrLab ?? null,
            contactNumber: data.contactNumber ?? null,
            followUpAction: data.followUpAction ?? null,
            notes: data.notes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.ANTENATAL_INVESTIGATION,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.ANTENATAL_INVESTIGATION,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          antenatalInvestigation: {
            id: inv.id,
            entryId: inv.entryId,
            pregnancyId: inv.pregnancyId,
            isCurrent: inv.isCurrent,
            investigationType: inv.investigationType,
            datePerformed: formatDateOnly(inv.datePerformed),
            resultValue: inv.resultValue,
            resultUnit: inv.resultUnit,
            resultStatus: inv.resultStatus,
            facilityOrLab: inv.facilityOrLab,
            contactNumber: inv.contactNumber,
            followUpAction: inv.followUpAction,
            notes: inv.notes,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "OPOCUS_FINDING") {
      const examDateObj = parseIsoDateOnly(data.examDate);
      if (!examDateObj || isFutureInNairobi(data.examDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          {
            examDate: ["Enter a valid calendar date not in the future."],
          },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "O-POCUS findings can only be added to an active pregnancy.",
            409,
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.OPOCUS_FINDING,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: examDateObj,
          },
        });

        const finding = await tx.opocusFinding.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            trimester: data.trimester,
            examDate: examDateObj,
            contactNumber: data.contactNumber ?? null,
            singleFetusNormal: data.singleFetusNormal ?? null,
            fetusCount: data.fetusCount ?? null,
            placentaFundalNormal: data.placentaFundalNormal ?? null,
            placentaLocation: data.placentaLocation ?? null,
            presentationCephalicNormal: data.presentationCephalicNormal ?? null,
            fetalPresentation: data.fetalPresentation ?? null,
            lieLongitudinalNormal: data.lieLongitudinalNormal ?? null,
            fetalLie: data.fetalLie ?? null,
            sdvpNormal: data.sdvpNormal ?? null,
            sdvpCm: data.sdvpCm ?? null,
            fhrNormal: data.fhrNormal ?? null,
            fhrBpm: data.fhrBpm ?? null,
            biometricsCorrelateNormal: data.biometricsCorrelateNormal ?? null,
            followUpCare: data.followUpCare,
            notes: data.notes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.OPOCUS_FINDING,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.OPOCUS_FINDING,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          opocusFinding: {
            id: finding.id,
            entryId: finding.entryId,
            pregnancyId: finding.pregnancyId,
            isCurrent: finding.isCurrent,
            trimester: finding.trimester,
            examDate: formatDateOnly(finding.examDate),
            contactNumber: finding.contactNumber,
            singleFetusNormal: finding.singleFetusNormal,
            fetusCount: finding.fetusCount,
            placentaFundalNormal: finding.placentaFundalNormal,
            placentaLocation: finding.placentaLocation,
            presentationCephalicNormal: finding.presentationCephalicNormal,
            fetalPresentation: finding.fetalPresentation,
            lieLongitudinalNormal: finding.lieLongitudinalNormal,
            fetalLie: finding.fetalLie,
            sdvpNormal: finding.sdvpNormal,
            sdvpCm: finding.sdvpCm !== null ? Number(finding.sdvpCm) : null,
            fhrNormal: finding.fhrNormal,
            fhrBpm: finding.fhrBpm,
            biometricsCorrelateNormal: finding.biometricsCorrelateNormal,
            followUpCare: finding.followUpCare,
            notes: finding.notes,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "PREVENTIVE_INTERVENTION") {
      const dateGivenObj = parseIsoDateOnly(data.dateGiven);
      if (!dateGivenObj || isFutureInNairobi(data.dateGiven)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          {
            dateGiven: ["Enter a valid calendar date not in the future."],
          },
        );
      }

      const nextDueObj = data.nextDueDate
        ? parseIsoDateOnly(data.nextDueDate)
        : null;
      if (data.nextDueDate && (!nextDueObj || data.nextDueDate < data.dateGiven)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          {
            nextDueDate: [
              "Next due date must be a valid date on or after the date given.",
            ],
          },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }
        if (pregnancy.currentState !== PregnancyState.ACTIVE) {
          throw new DomainConflictError(
            "PREGNANCY_NOT_ACTIVE",
            "Preventive interventions can only be added to an active pregnancy.",
            409,
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.PREVENTIVE_INTERVENTION,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: dateGivenObj,
          },
        });

        const item = await tx.preventiveIntervention.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            category: data.category,
            itemName: data.itemName,
            doseNumber: data.doseNumber ?? null,
            contactNumber: data.contactNumber ?? null,
            gestationWeeks: data.gestationWeeks ?? null,
            quantityDispensed: data.quantityDispensed ?? null,
            dosageInstructions: data.dosageInstructions ?? null,
            dateGiven: dateGivenObj,
            nextDueDate: nextDueObj,
            continued: data.continued ?? null,
            adherenceNotes: data.adherenceNotes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.PREVENTIVE_INTERVENTION,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.PREVENTIVE_INTERVENTION,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          preventiveIntervention: {
            id: item.id,
            entryId: item.entryId,
            pregnancyId: item.pregnancyId,
            isCurrent: item.isCurrent,
            category: item.category,
            itemName: item.itemName,
            doseNumber: item.doseNumber,
            contactNumber: item.contactNumber,
            gestationWeeks: item.gestationWeeks,
            quantityDispensed: item.quantityDispensed,
            dosageInstructions: item.dosageInstructions,
            dateGiven: formatDateOnly(item.dateGiven),
            nextDueDate: item.nextDueDate
              ? formatDateOnly(item.nextDueDate)
              : null,
            continued: item.continued,
            adherenceNotes: item.adherenceNotes,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "SEROLOGY_FOLLOWUP") {
      const testDateObj = parseIsoDateOnly(data.testDate);
      if (!testDateObj || isFutureInNairobi(data.testDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { testDate: ["Enter a valid calendar date not in the future."] },
        );
      }
      const dateTestedPosObj = data.dateTestedPositive
        ? parseIsoDateOnly(data.dateTestedPositive)
        : null;
      if (data.dateTestedPositive && (!dateTestedPosObj || isFutureInNairobi(data.dateTestedPositive))) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateTestedPositive: ["Enter a valid calendar date not in the future."],
        });
      }
      const dateArtObj = data.dateArtInitiated
        ? parseIsoDateOnly(data.dateArtInitiated)
        : null;
      if (data.dateArtInitiated && (!dateArtObj || isFutureInNairobi(data.dateArtInitiated))) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateArtInitiated: ["Enter a valid calendar date not in the future."],
        });
      }
      const vlDateObj = data.viralLoadDate
        ? parseIsoDateOnly(data.viralLoadDate)
        : null;
      if (data.viralLoadDate && (!vlDateObj || isFutureInNairobi(data.viralLoadDate))) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          viralLoadDate: ["Enter a valid calendar date not in the future."],
        });
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.SEROLOGY_FOLLOWUP,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: testDateObj,
          },
        });

        const row = await tx.serologyFollowup.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            timepoint: data.timepoint,
            testDate: testDateObj,
            hivResult: data.hivResult ?? null,
            syphilisResult: data.syphilisResult ?? null,
            hepatitisBResult: data.hepatitisBResult ?? null,
            prepEligibilityAssessed: data.prepEligibilityAssessed ?? null,
            dateTestedPositive: dateTestedPosObj,
            dateArtInitiated: dateArtObj,
            artRegimen: data.artRegimen ?? null,
            viralLoadStage: data.viralLoadStage ?? null,
            viralLoadDate: vlDateObj,
            viralLoadResult: data.viralLoadResult ?? null,
            infantFeedingCounselled: data.infantFeedingCounselled ?? null,
            exclusiveBfCounselled: data.exclusiveBfCounselled ?? null,
            earlyInitiationCounselled: data.earlyInitiationCounselled ?? null,
            notes: data.notes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.SEROLOGY_FOLLOWUP,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.SEROLOGY_FOLLOWUP,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          serologyFollowup: {
            id: row.id,
            entryId: row.entryId,
            pregnancyId: row.pregnancyId,
            isCurrent: row.isCurrent,
            timepoint: row.timepoint,
            testDate: formatDateOnly(row.testDate),
            hivResult: row.hivResult,
            syphilisResult: row.syphilisResult,
            hepatitisBResult: row.hepatitisBResult,
            artRegimen: row.artRegimen,
            viralLoadStage: row.viralLoadStage,
            viralLoadResult: row.viralLoadResult,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "CONFIDENTIAL_IPV_ASSESSMENT") {
      const assessmentDateObj = parseIsoDateOnly(data.assessmentDate);
      if (!assessmentDateObj || isFutureInNairobi(data.assessmentDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { assessmentDate: ["Enter a valid calendar date not in the future."] },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CONFIDENTIAL_IPV_ASSESSMENT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: assessmentDateObj,
          },
        });

        const row = await tx.confidentialIpvAssessment.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            encounterContext: data.encounterContext,
            contactNumber: data.contactNumber ?? null,
            assessmentDate: assessmentDateObj,
            screeningDone: data.screeningDone,
            disclosureStatus: data.disclosureStatus,
            safetyPlanDiscussed: data.safetyPlanDiscussed ?? null,
            referralOffered: data.referralOffered ?? null,
            referralDetails: data.referralDetails ?? null,
            clinicianNotes: data.clinicianNotes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.CONFIDENTIAL_IPV_ASSESSMENT,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.CONFIDENTIAL_IPV_ASSESSMENT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          confidentialIpvAssessment: {
            id: row.id,
            entryId: row.entryId,
            pregnancyId: row.pregnancyId,
            isCurrent: row.isCurrent,
            encounterContext: row.encounterContext,
            assessmentDate: formatDateOnly(row.assessmentDate),
            screeningDone: row.screeningDone,
            disclosureStatus: row.disclosureStatus,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "DELIVERY_RECORD") {
      const deliveryDateObj = parseIsoDateOnly(data.deliveryDate);
      if (!deliveryDateObj || isFutureInNairobi(data.deliveryDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { deliveryDate: ["Enter a valid calendar date not in the future."] },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.DELIVERY_RECORD,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: deliveryDateObj,
          },
        });

        const row = await tx.deliveryRecord.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            deliveryDate: deliveryDateObj,
            deliveryTime: data.deliveryTime ?? null,
            gestationWeeks: data.gestationWeeks ?? null,
            termStatus: data.termStatus ?? null,
            placeOfChildbirth: data.placeOfChildbirth,
            modeOfBirth: data.modeOfBirth,
            maternalCondition: data.maternalCondition ?? null,
            bpSystolic: data.bpSystolic ?? null,
            bpDiastolic: data.bpDiastolic ?? null,
            pulseBpm: data.pulseBpm ?? null,
            temperatureC: data.temperatureC ?? null,
            complications: data.complications
              ? (data.complications as Prisma.InputJsonValue)
              : Prisma.DbNull,
            motherDrugsAdministered: data.motherDrugsAdministered
              ? (data.motherDrugsAdministered as Prisma.InputJsonValue)
              : Prisma.DbNull,
            motherOtherDrugs: data.motherOtherDrugs ?? null,
            postpartumFpGiven: data.postpartumFpGiven ?? null,
            conductedByCadre: data.conductedByCadre ?? null,
            skinToSkinImmediate: data.skinToSkinImmediate ?? null,
            breastfeedingWithin1Hr: data.breastfeedingWithin1Hr ?? null,
            apgar1Min: data.apgar1Min ?? null,
            apgar5Min: data.apgar5Min ?? null,
            apgar10Min: data.apgar10Min ?? null,
            resuscitationDone: data.resuscitationDone ?? null,
            babyDrugsAdministered: data.babyDrugsAdministered
              ? (data.babyDrugsAdministered as Prisma.InputJsonValue)
              : Prisma.DbNull,
            birthLengthCm: data.birthLengthCm ?? null,
            headCircumferenceCm: data.headCircumferenceCm ?? null,
            delayedBathing24Hr: data.delayedBathing24Hr ?? null,
            notes: data.notes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.DELIVERY_RECORD,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.DELIVERY_RECORD,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          deliveryRecord: {
            id: row.id,
            entryId: row.entryId,
            pregnancyId: row.pregnancyId,
            isCurrent: row.isCurrent,
            deliveryDate: formatDateOnly(row.deliveryDate),
            modeOfBirth: row.modeOfBirth,
            placeOfChildbirth: row.placeOfChildbirth,
            complications: parseDeliveryComplications(row.complications),
            motherDrugsAdministered: parseMotherDeliveryDrugs(
              row.motherDrugsAdministered,
            ),
            babyDrugsAdministered: parseBabyDeliveryDrugs(
              row.babyDrugsAdministered,
            ),
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "MATERNAL_POSTNATAL_VISIT") {
      const visitDateObj = parseIsoDateOnly(data.visitDate);
      if (!visitDateObj || isFutureInNairobi(data.visitDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { visitDate: ["Enter a valid calendar date not in the future."] },
        );
      }
      const nextVisitObj = data.nextVisitDate
        ? parseIsoDateOnly(data.nextVisitDate)
        : null;
      if (data.nextVisitDate && (!nextVisitObj || data.nextVisitDate < data.visitDate)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Next visit date must be on or after the visit date."],
        });
      }
      const hasQ1 = data.phq2Q1 !== null && data.phq2Q1 !== undefined;
      const hasQ2 = data.phq2Q2 !== null && data.phq2Q2 !== undefined;
      if (hasQ1 !== hasQ2) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please answer both PHQ-2 questions or leave both blank.",
          400,
          { [hasQ1 ? "phq2Q2" : "phq2Q1"]: ["Please answer both PHQ-2 questions."] },
        );
      }
      const phq2Result = computePhq2Score(data.phq2Q1, data.phq2Q2);

      const result = await runAuditedTransaction(async (tx) => {
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.MATERNAL_POSTNATAL_VISIT,
            targetType: GrantTargetType.PREGNANCY,
            targetId: pregnancy.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: visitDateObj,
          },
        });

        const row = await tx.maternalPostnatalVisit.create({
          data: {
            entryId: recordEntry.id,
            pregnancyId: pregnancy.id,
            isCurrent: true,
            visitTiming: data.visitTiming,
            visitDate: visitDateObj,
            bpSystolic: data.bpSystolic ?? null,
            bpDiastolic: data.bpDiastolic ?? null,
            temperatureC: data.temperatureC ?? null,
            pulseBpm: data.pulseBpm ?? null,
            respiratoryRate: data.respiratoryRate ?? null,
            generalCondition: data.generalCondition ?? null,
            breastExam: data.breastExam ?? null,
            csWoundStatus: data.csWoundStatus ?? null,
            sutureLineStatus: data.sutureLineStatus ?? null,
            uterineInvolution: data.uterineInvolution ?? null,
            pelvicExam: data.pelvicExam ?? null,
            episiotomyOrTear: data.episiotomyOrTear ?? null,
            fistulaScreened: data.fistulaScreened ?? null,
            fistulaResult: data.fistulaResult ?? null,
            lochiaNotes: data.lochiaNotes ?? null,
            haemoglobinGdl: data.haemoglobinGdl ?? null,
            fpCounselled: data.fpCounselled ?? null,
            fpMethod: data.fpMethod ?? null,
            cervicalCancerScreened: data.cervicalCancerScreened ?? null,
            cervicalScreeningMethod: data.cervicalScreeningMethod ?? null,
            cervicalScreeningResult: data.cervicalScreeningResult ?? null,
            breastCancerExamResult: data.breastCancerExamResult ?? null,
            groupPncEnrolled: data.groupPncEnrolled ?? null,
            phq2Q1: data.phq2Q1 ?? null,
            phq2Q2: data.phq2Q2 ?? null,
            phq2Score: phq2Result?.score ?? null,
            clinicalNotes: data.clinicalNotes ?? null,
            nextVisitDate: nextVisitObj,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.MATERNAL_POSTNATAL_VISIT,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.MATERNAL_POSTNATAL_VISIT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          maternalPostnatalVisit: {
            id: row.id,
            entryId: row.entryId,
            pregnancyId: row.pregnancyId,
            isCurrent: row.isCurrent,
            visitTiming: row.visitTiming,
            visitDate: formatDateOnly(row.visitDate),
            phq2Q1: row.phq2Q1,
            phq2Q2: row.phq2Q2,
            phq2Score: row.phq2Score,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "EXPOSED_INFANT_EID") {
      const sampleDateObj = parseIsoDateOnly(data.sampleDate);
      if (!sampleDateObj || isFutureInNairobi(data.sampleDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { sampleDate: ["Enter a valid calendar date not in the future."] },
        );
      }

      const result = await runAuditedTransaction(async (tx) => {
        const child = await tx.childProfile.findUnique({
          where: { id: data.childId },
          include: {
            profileEntries: { where: { isCurrent: true }, take: 1 },
          },
        });
        if (!child) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }
        const dobIso = child.profileEntries[0]
          ? formatDateOnly(child.profileEntries[0].dateOfBirth)
          : formatDateOnly(child.createdAt);
        const effectiveState = computeEffectiveChildState(child.currentState, dobIso);
        if (effectiveState !== ChildState.ACTIVE) {
          throw new DomainConflictError(
            "CHILD_NOT_ACTIVE",
            "EID records can only be added to an active child profile.",
            409,
          );
        }
        if (data.sampleDate < dobIso) {
          throw new DomainConflictError(
            "VALIDATION_ERROR",
            "Sample date cannot be before the child's date of birth.",
            400,
            { sampleDate: ["Sample date cannot be before the child's date of birth."] },
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.EXPOSED_INFANT_EID,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: sampleDateObj,
          },
        });

        const row = await tx.exposedInfantEid.create({
          data: {
            entryId: recordEntry.id,
            childId: child.id,
            isCurrent: true,
            testMilestone: data.testMilestone,
            sampleDate: sampleDateObj,
            result: data.result,
            riskCategory: data.riskCategory ?? null,
            arvProphylaxisRegimen: data.arvProphylaxisRegimen ?? null,
            ctxProphylaxisStarted: data.ctxProphylaxisStarted ?? null,
            hepBBirthDoseGiven: data.hepBBirthDoseGiven ?? null,
            hepBImmunoglobulinGiven: data.hepBImmunoglobulinGiven ?? null,
            notes: data.notes ?? null,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.EXPOSED_INFANT_EID,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.EXPOSED_INFANT_EID,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          exposedInfantEid: {
            id: row.id,
            entryId: row.entryId,
            childId: row.childId,
            isCurrent: row.isCurrent,
            testMilestone: row.testMilestone,
            sampleDate: formatDateOnly(row.sampleDate),
            result: row.result,
            riskCategory: row.riskCategory,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "CHILD_POSTNATAL_VISIT") {
      const visitDateObj = parseIsoDateOnly(data.visitDate);
      if (!visitDateObj || isFutureInNairobi(data.visitDate)) {
        return jsonError(
          "VALIDATION_ERROR",
          "Please check the highlighted fields.",
          400,
          { visitDate: ["Enter a valid calendar date not in the future."] },
        );
      }
      const nextVisitObj = data.nextVisitDate
        ? parseIsoDateOnly(data.nextVisitDate)
        : null;
      if (data.nextVisitDate && (!nextVisitObj || data.nextVisitDate < data.visitDate)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Next visit date must be on or after the visit date."],
        });
      }

      const result = await runAuditedTransaction(async (tx) => {
        const child = await tx.childProfile.findUnique({
          where: { id: data.childId },
          include: {
            profileEntries: { where: { isCurrent: true }, take: 1 },
          },
        });
        if (!child) {
          throw new DomainConflictError("FORBIDDEN", "You do not have access to this.", 403);
        }
        const dobIso = child.profileEntries[0]
          ? formatDateOnly(child.profileEntries[0].dateOfBirth)
          : formatDateOnly(child.createdAt);
        const effectiveState = computeEffectiveChildState(child.currentState, dobIso);
        if (effectiveState !== ChildState.ACTIVE) {
          throw new DomainConflictError(
            "CHILD_NOT_ACTIVE",
            "Postnatal visits can only be added to an active child profile.",
            409,
          );
        }
        if (data.visitDate < dobIso) {
          throw new DomainConflictError(
            "VALIDATION_ERROR",
            "Visit date cannot be before the child's date of birth.",
            400,
            { visitDate: ["Visit date cannot be before the child's date of birth."] },
          );
        }

        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.CHILD_POSTNATAL_VISIT,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: visitDateObj,
          },
        });

        const row = await tx.childPostnatalVisit.create({
          data: {
            entryId: recordEntry.id,
            childId: child.id,
            isCurrent: true,
            visitTiming: data.visitTiming,
            visitDate: visitDateObj,
            generalCondition: data.generalCondition ?? null,
            temperatureC: data.temperatureC ?? null,
            respiratoryRate: data.respiratoryRate ?? null,
            oxygenSaturationPct: data.oxygenSaturationPct ?? null,
            pallorPresent: data.pallorPresent ?? null,
            jaundicePresent: data.jaundicePresent ?? null,
            dehydrationPresent: data.dehydrationPresent ?? null,
            wetDiapersPerDay: data.wetDiapersPerDay ?? null,
            exclusiveBreastfeeding: data.exclusiveBreastfeeding ?? null,
            bfPositioningCorrect: data.bfPositioningCorrect ?? null,
            bfAttachmentGood: data.bfAttachmentGood ?? null,
            unableToBreastfeed: data.unableToBreastfeed ?? null,
            otherFeedsBefore6Mo: data.otherFeedsBefore6Mo ?? null,
            umbilicalCordStatus: data.umbilicalCordStatus ?? null,
            sleepProblems: data.sleepProblems ?? null,
            irritable: data.irritable ?? null,
            lethargy: data.lethargy ?? null,
            immunizationStarted: data.immunizationStarted ?? null,
            pretermSupplements: data.pretermSupplements
              ? (data.pretermSupplements as Prisma.InputJsonValue)
              : Prisma.DbNull,
            sickleCellScreening: data.sickleCellScreening ?? null,
            clinicalNotes: data.clinicalNotes ?? null,
            nextVisitDate: nextVisitObj,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.CHILD_POSTNATAL_VISIT,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.CHILD_POSTNATAL_VISIT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          childPostnatalVisit: {
            id: row.id,
            entryId: row.entryId,
            childId: row.childId,
            isCurrent: row.isCurrent,
            visitTiming: row.visitTiming,
            visitDate: formatDateOnly(row.visitDate),
            generalCondition: row.generalCondition,
            pretermSupplements: parsePretermSupplements(row.pretermSupplements),
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "BIRTH_REPORT") {
      const result = await runAuditedTransaction(async (tx) => {
        // S3-CR-13: Permitted on ACTIVE, CLOSED_WITH_BIRTH, or ENDED_WITHOUT_LIVE_BIRTH while pregnancy grant is ACTIVE
        const pregnancy = await tx.pregnancyEpisode.findUnique({
          where: { id: data.pregnancyId },
          select: { id: true, motherId: true, currentState: true },
        });
        if (!pregnancy) {
          throw new DomainConflictError(
            "FORBIDDEN",
            "You do not have access to this.",
            403,
          );
        }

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

        for (const item of data.newborns) {
          const birthDateObj = parseIsoDateOnly(item.birthDate);
          if (!birthDateObj) {
            throw new DomainConflictError(
              "VALIDATION_ERROR",
              "Enter a valid birth date (YYYY-MM-DD).",
              400,
            );
          }

          let outcomeRowId: string;
          if (item.existingOutcomeId) {
            const matchedOutcome = existingOutcomes.find(
              (existing) => existing.id === item.existingOutcomeId,
            );
            if (!matchedOutcome) {
              throw new DomainConflictError(
                "INVALID_OUTCOME",
                "The selected newborn outcome does not belong to this pregnancy.",
                400,
              );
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
              origin: RecordOrigin.CLINIC_RECORDED,
              authorUserId: auth.user.userId,
              creatingClinicId: clinicId,
              eventDate: birthDateObj,
            },
          });

          const outcomeEnum =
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
              outcome: outcomeEnum,
              placeOfBirth: data.placeOfBirth,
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
          });

          await writeAuditEvent(
            tx,
            {
              actorUserId: auth.user.userId,
              actorRole: UserRole.HEALTHCARE_WORKER,
              clinicId,
              actionType: "CLINIC_ENTRY_CREATE",
              targetType: RecordType.BIRTH_REPORT,
              targetId: recordEntry.id,
              outcome: AuditOutcome.SUCCESS,
            },
            faultHeader,
          );

          const currentReportsForOutcome = await tx.birthReport.findMany({
            where: { newbornOutcomeId: outcomeRowId, isCurrent: true },
            select: { outcome: true },
          });

          const distinctOutcomes = new Set(
            currentReportsForOutcome.map((r) => r.outcome),
          );
          const hasDisagreement =
            currentReportsForOutcome.length >= 2 &&
            distinctOutcomes.has(BirthOutcome.LIVE_BIRTH) &&
            distinctOutcomes.has(BirthOutcome.STILLBIRTH);

          const existingProposal = await tx.childProfileProposal.findUnique({
            where: { newbornOutcomeId: outcomeRowId },
          });
          const existingChild = await tx.childProfile.findUnique({
            where: { newbornOutcomeId: outcomeRowId },
            select: { id: true },
          });

          const sexEnum =
            item.sex === "FEMALE"
              ? ChildSex.FEMALE
              : item.sex === "MALE"
                ? ChildSex.MALE
                : ChildSex.UNSPECIFIED;

          if (hasDisagreement) {
            const heldProposal = existingProposal
              ? await tx.childProfileProposal.update({
                  where: { id: existingProposal.id },
                  data: { state: ProposalState.ON_HOLD },
                })
              : await tx.childProfileProposal.create({
                  data: {
                    newbornOutcomeId: outcomeRowId,
                    motherId: pregnancy.motherId,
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
          } else if (outcomeEnum === BirthOutcome.LIVE_BIRTH) {
            if (!existingProposal && !existingChild) {
              const createdProposal = await tx.childProfileProposal.create({
                data: {
                  newbornOutcomeId: outcomeRowId,
                  motherId: pregnancy.motherId,
                  state: ProposalState.PENDING,
                  provisionalName: item.provisionalName,
                  sex: sexEnum,
                  birthDate: birthDateObj,
                },
              });
              touchedProposals.set(createdProposal.id, {
                id: createdProposal.id,
                newbornOutcomeId: createdProposal.newbornOutcomeId,
                state: createdProposal.state,
                provisionalName: createdProposal.provisionalName,
                sex: createdProposal.sex,
                birthDate: formatDateOnly(createdProposal.birthDate),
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
            where: { birthEventId: birthEvent.id, isCurrent: true },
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
            data: { currentState: pregnancyState, closedAt: now },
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
            data: { state: ReminderPlanState.CANCELLED },
          });
        }

        return {
          entryId: createdReports[0]?.entryId ?? "",
          recordType: RecordType.BIRTH_REPORT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          pregnancyState,
          reports: createdReports,
          proposals: Array.from(touchedProposals.values()),
        };
      });

      return jsonOk(result, { status: 201 });
    }

    // Child-targeted clinical entries
    const child = await prisma.childProfile.findUnique({
      where: { id: data.childId },
      include: {
        profileEntries: { where: { isCurrent: true }, take: 1 },
      },
    });
    if (!child) {
      return jsonError("FORBIDDEN", "You do not have access to this.", 403);
    }

    const dobIso = child.profileEntries[0]
      ? formatDateOnly(child.profileEntries[0].dateOfBirth)
      : formatDateOnly(child.createdAt);
    const effectiveState = computeEffectiveChildState(
      child.currentState,
      dobIso,
    );

    if (data.recordType === "IMMUNIZATION") {
      if (effectiveState !== ChildState.ACTIVE) {
        return jsonError(
          "CHILD_NOT_ACTIVE",
          "New immunization entries cannot be added for this child record.",
          409,
        );
      }

      const dateGivenObj = parseIsoDateOnly(data.dateGiven);
      if (!dateGivenObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateGiven: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }
      if (data.dateGiven < dobIso) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateGiven: ["Date given cannot be before the child's date of birth."],
        });
      }
      if (isOnOrAfterSixthBirthday(data.dateGiven, dobIso)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateGiven: [
            "Immunizations dated on or after the child's 6th birthday cannot be recorded.",
          ],
        });
      }
      if (isFutureInNairobi(data.dateGiven)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          dateGiven: ["Date given cannot be in the future."],
        });
      }

      const nextVisitObj = data.nextVisitDate
        ? parseIsoDateOnly(data.nextVisitDate)
        : null;
      if (data.nextVisitDate && !nextVisitObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }
      if (data.nextVisitDate && data.nextVisitDate < data.dateGiven) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          nextVisitDate: ["Next visit date cannot be before the date given."],
        });
      }

      const antigenEnum = ANTIGEN_MAP[data.antigen];

      const result = await runAuditedTransaction(async (tx) => {
        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.IMMUNIZATION,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: dateGivenObj,
          },
        });

        const imm = await tx.immunizationAdministration.create({
          data: {
            entryId: recordEntry.id,
            childId: child.id,
            antigen: antigenEnum,
            doseLabel: data.doseLabel,
            dateGiven: dateGivenObj,
            nextVisitDate: nextVisitObj,
            isCurrent: true,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.IMMUNIZATION,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        return {
          entryId: recordEntry.id,
          recordType: RecordType.IMMUNIZATION,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          immunization: {
            id: imm.id,
            antigen: imm.antigen,
            doseLabel: imm.doseLabel,
            dateGiven: formatDateOnly(imm.dateGiven),
            nextVisitDate: imm.nextVisitDate
              ? formatDateOnly(imm.nextVisitDate)
              : null,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    if (data.recordType === "GROWTH_MEASUREMENT") {
      if (effectiveState !== ChildState.ACTIVE) {
        return jsonError(
          "CHILD_NOT_ACTIVE",
          "New growth measurements cannot be added for this child record.",
          409,
        );
      }

      if (
        (data.weightKg === null || data.weightKg === undefined) &&
        (data.lengthHeightCm === null || data.lengthHeightCm === undefined)
      ) {
        return jsonError(
          "VALIDATION_ERROR",
          "Enter weight, length/height, or both.",
          400,
          { weightKg: ["Enter weight, length/height, or both."] },
        );
      }

      const measuredDateObj = parseIsoDateOnly(data.measuredDate);
      if (!measuredDateObj) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          measuredDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
        });
      }
      if (data.measuredDate < dobIso) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          measuredDate: [
            "Measurement date cannot be before the child's date of birth.",
          ],
        });
      }
      if (isOnOrAfterSixthBirthday(data.measuredDate, dobIso)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          measuredDate: [
            "Growth measurements dated on or after the child's 6th birthday cannot be recorded.",
          ],
        });
      }
      if (isFutureInNairobi(data.measuredDate)) {
        return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
          measuredDate: ["Measurement date cannot be in the future."],
        });
      }

      const result = await runAuditedTransaction(async (tx) => {
        const recordEntry = await tx.recordEntry.create({
          data: {
            recordType: RecordType.GROWTH_MEASUREMENT,
            targetType: GrantTargetType.CHILD,
            targetId: child.id,
            origin: RecordOrigin.CLINIC_RECORDED,
            authorUserId: auth.user.userId,
            creatingClinicId: clinicId,
            eventDate: measuredDateObj,
          },
        });

        const measurement = await tx.growthMeasurement.create({
          data: {
            entryId: recordEntry.id,
            childId: child.id,
            measuredDate: measuredDateObj,
            weightKg: data.weightKg ?? null,
            lengthHeightCm: data.lengthHeightCm ?? null,
            isCurrent: true,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: auth.user.userId,
            actorRole: UserRole.HEALTHCARE_WORKER,
            clinicId,
            actionType: "CLINIC_ENTRY_CREATE",
            targetType: RecordType.GROWTH_MEASUREMENT,
            targetId: recordEntry.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );

        const ageAtMeasurement = computeElapsedAge(dobIso, data.measuredDate);
        return {
          entryId: recordEntry.id,
          recordType: RecordType.GROWTH_MEASUREMENT,
          origin: RecordOrigin.CLINIC_RECORDED,
          verificationStatus: "UNVERIFIED" as const,
          measurement: {
            id: measurement.id,
            measuredDate: formatDateOnly(measurement.measuredDate),
            completedMonthsAtMeasurement:
              ageAtMeasurement.totalCompletedMonths,
            weightKg:
              measurement.weightKg !== null
                ? Number(measurement.weightKg)
                : null,
            lengthHeightCm:
              measurement.lengthHeightCm !== null
                ? Number(measurement.lengthHeightCm)
                : null,
          },
        };
      });

      return jsonOk(result, { status: 201 });
    }

    // CHILD_LIFECYCLE (record DECEASED)
    if (child.currentState === ChildState.DECEASED) {
      return jsonError(
        "CHILD_ALREADY_DECEASED",
        "This child record is already marked as deceased.",
        409,
      );
    }

    if (data.effectiveDate < dobIso) {
      return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
        effectiveDate: [
          "Effective date cannot be before the child's date of birth.",
        ],
      });
    }

    const effectiveDateObj = parseIsoDateOnly(data.effectiveDate);
    if (!effectiveDateObj) {
      return jsonError("VALIDATION_ERROR", "Please check the highlighted fields.", 400, {
        effectiveDate: ["Enter a valid calendar date (YYYY-MM-DD)."],
      });
    }

    const result = await runAuditedTransaction(async (tx) => {
      await tx.childLifecycleHistory.updateMany({
        where: { childId: child.id, isCurrent: true },
        data: { isCurrent: false },
      });

      const recordEntry = await tx.recordEntry.create({
        data: {
          recordType: RecordType.CHILD_LIFECYCLE,
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          origin: RecordOrigin.CLINIC_RECORDED,
          authorUserId: auth.user.userId,
          creatingClinicId: clinicId,
          eventDate: effectiveDateObj,
        },
      });

      await tx.childLifecycleHistory.create({
        data: {
          childId: child.id,
          entryId: recordEntry.id,
          state: ChildState.DECEASED,
          effectiveDate: effectiveDateObj,
          isCurrent: true,
        },
      });

      await tx.childProfile.update({
        where: { id: child.id },
        data: { currentState: ChildState.DECEASED },
      });

      await tx.reminderPlan.updateMany({
        where: {
          targetType: GrantTargetType.CHILD,
          targetId: child.id,
          state: ReminderPlanState.PLANNED,
        },
        data: { state: ReminderPlanState.CANCELLED },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.HEALTHCARE_WORKER,
          clinicId,
          actionType: "CLINIC_ENTRY_CREATE",
          targetType: RecordType.CHILD_LIFECYCLE,
          targetId: recordEntry.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        entryId: recordEntry.id,
        recordType: RecordType.CHILD_LIFECYCLE,
        origin: RecordOrigin.CLINIC_RECORDED,
        verificationStatus: "UNVERIFIED" as const,
        childState: ChildState.DECEASED,
        effectiveDate: data.effectiveDate,
      };
    });

    return jsonOk(result, { status: 201 });
  } catch (error: unknown) {
    if (error instanceof DomainConflictError) {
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
