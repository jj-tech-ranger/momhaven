import { z } from "zod";
import type { RecordOrigin } from "@/generated/prisma/client";
import type { VerificationStatus } from "@/lib/pregnancy";

export const ANC_MIN_CONTACT_NUMBER = 1;
export const ANC_MAX_CONTACT_NUMBER = 20;

export const ANC_CONTACT_NUMBERS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
] as const;

export const URINALYSIS_FINDING_CODES = [
  "NORMAL",
  "PROTEINS",
  "GLUCOSE",
  "PUS_CELLS",
  "ABNORMAL_COLOUR",
  "KETONES",
] as const;

export type UrinalysisFindingCode = (typeof URINALYSIS_FINDING_CODES)[number];

export const URINALYSIS_FINDING_LABELS: Record<UrinalysisFindingCode, string> =
  {
    NORMAL: "Normal",
    PROTEINS: "Proteins",
    GLUCOSE: "Glucose",
    PUS_CELLS: "Pus cells",
    ABNORMAL_COLOUR: "Abnormal colour",
    KETONES: "Ketones",
  };

export const DANGER_SIGN_CODES = [
  "VAGINAL_BLEEDING",
  "BREAKING_WATERS",
  "CONVULSIONS",
  "SEVERE_HEADACHE",
  "SEVERE_ABDOMINAL_PAIN",
  "REDUCED_FETAL_MOVEMENT",
  "FEVER",
  "SWELLING_FACE_HANDS",
  "FOUL_DISCHARGE",
  "UNUSUAL_TIREDNESS",
] as const;

export type DangerSignCode = (typeof DANGER_SIGN_CODES)[number];

export const DANGER_SIGN_LABELS: Record<DangerSignCode, string> = {
  VAGINAL_BLEEDING: "Vaginal bleeding",
  BREAKING_WATERS: "Breaking of waters (fluid leakage)",
  CONVULSIONS: "Convulsions / fits",
  SEVERE_HEADACHE: "Severe headache or blurred vision",
  SEVERE_ABDOMINAL_PAIN: "Severe abdominal pain",
  REDUCED_FETAL_MOVEMENT: "Reduced or absent fetal movement",
  FEVER: "High fever",
  SWELLING_FACE_HANDS: "Swelling of face, hands, or feet",
  FOUL_DISCHARGE: "Foul-smelling vaginal discharge",
  UNUSUAL_TIREDNESS: "Unusual tiredness or breathlessness",
};

export const DANGER_SIGN_STATES = [
  "PRESENT",
  "ABSENT",
  "NOT_ASSESSED",
] as const;

export type DangerSignState = (typeof DANGER_SIGN_STATES)[number];

export type DangerSignsMap = Record<DangerSignCode, DangerSignState>;

export const PHQ2_SCORE_VALUES = [0, 1, 2, 3] as const;

export interface Phq2Result {
  score: number;
  requiresPsychologistReferral: boolean;
}

export function computePhq2Score(
  q1: number | null | undefined,
  q2: number | null | undefined,
): Phq2Result | null {
  if (q1 === null || q1 === undefined || q2 === null || q2 === undefined) {
    return null;
  }
  if (
    !Number.isInteger(q1) ||
    !Number.isInteger(q2) ||
    q1 < 0 ||
    q1 > 3 ||
    q2 < 0 ||
    q2 > 3
  ) {
    throw new RangeError("PHQ-2 answers must be integers between 0 and 3.");
  }
  const score = q1 + q2;
  return {
    score,
    requiresPsychologistReferral: score >= 3,
  };
}

export function computeBmi(
  weightKg: number | null | undefined,
  heightCm: number | null | undefined,
): number | null {
  if (
    weightKg === null ||
    weightKg === undefined ||
    heightCm === null ||
    heightCm === undefined
  ) {
    return null;
  }
  if (
    !Number.isFinite(weightKg) ||
    !Number.isFinite(heightCm) ||
    weightKg <= 0 ||
    heightCm <= 0
  ) {
    return null;
  }
  const heightM = heightCm / 100;
  const raw = weightKg / (heightM * heightM);
  return Math.round(raw * 10) / 10;
}

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

export const urinalysisFindingsSchema = z
  .array(z.enum(URINALYSIS_FINDING_CODES))
  .max(URINALYSIS_FINDING_CODES.length)
  .optional()
  .nullable()
  .transform((value) => {
    if (!value || value.length === 0) {
      return null;
    }
    return Array.from(new Set(value));
  });

const dangerSignStateEnum = z.enum(DANGER_SIGN_STATES);

export const dangerSignsSchema = z
  .object({
    VAGINAL_BLEEDING: dangerSignStateEnum.optional(),
    BREAKING_WATERS: dangerSignStateEnum.optional(),
    CONVULSIONS: dangerSignStateEnum.optional(),
    SEVERE_HEADACHE: dangerSignStateEnum.optional(),
    SEVERE_ABDOMINAL_PAIN: dangerSignStateEnum.optional(),
    REDUCED_FETAL_MOVEMENT: dangerSignStateEnum.optional(),
    FEVER: dangerSignStateEnum.optional(),
    SWELLING_FACE_HANDS: dangerSignStateEnum.optional(),
    FOUL_DISCHARGE: dangerSignStateEnum.optional(),
    UNUSUAL_TIREDNESS: dangerSignStateEnum.optional(),
  })
  .strict()
  .optional()
  .nullable()
  .transform((value): DangerSignsMap | null => {
    if (!value) {
      return null;
    }
    const providedCount = DANGER_SIGN_CODES.filter(
      (code) => value[code] !== undefined,
    ).length;
    if (providedCount === 0) {
      return null;
    }
    return {
      VAGINAL_BLEEDING: value.VAGINAL_BLEEDING ?? "NOT_ASSESSED",
      BREAKING_WATERS: value.BREAKING_WATERS ?? "NOT_ASSESSED",
      CONVULSIONS: value.CONVULSIONS ?? "NOT_ASSESSED",
      SEVERE_HEADACHE: value.SEVERE_HEADACHE ?? "NOT_ASSESSED",
      SEVERE_ABDOMINAL_PAIN: value.SEVERE_ABDOMINAL_PAIN ?? "NOT_ASSESSED",
      REDUCED_FETAL_MOVEMENT: value.REDUCED_FETAL_MOVEMENT ?? "NOT_ASSESSED",
      FEVER: value.FEVER ?? "NOT_ASSESSED",
      SWELLING_FACE_HANDS: value.SWELLING_FACE_HANDS ?? "NOT_ASSESSED",
      FOUL_DISCHARGE: value.FOUL_DISCHARGE ?? "NOT_ASSESSED",
      UNUSUAL_TIREDNESS: value.UNUSUAL_TIREDNESS ?? "NOT_ASSESSED",
    };
  });

export const previousPregnancyRowSchema = z.object({
  order: z.number().int().min(1).max(30),
  year: z.number().int().min(1950).max(2100).optional().nullable(),
  ancVisits: z.number().int().min(0).max(30).optional().nullable(),
  placeOfBirth: optionalTrimmedText(120),
  rhesusAntiD: optionalTrimmedText(80),
  gestationWeeks: z.number().int().min(4).max(46).optional().nullable(),
  modeOfBirth: optionalTrimmedText(80),
  birthWeightGrams: z.number().int().min(200).max(8000).optional().nullable(),
  sex: z.enum(["FEMALE", "MALE", "UNSPECIFIED"]).optional().nullable(),
  outcome: optionalTrimmedText(80),
  complications: optionalTrimmedText(300),
});

export type PreviousPregnancyRow = z.infer<typeof previousPregnancyRowSchema>;

export const previousPregnanciesSchema = z
  .array(previousPregnancyRowSchema)
  .max(20)
  .optional()
  .nullable()
  .transform((rows) => (rows && rows.length > 0 ? rows : null));

export const maternalBookingProfileFieldsSchema = z.object({
  ancNumber: optionalTrimmedText(60),
  pncNumber: optionalTrimmedText(60),
  groupAnc: z.boolean().optional().nullable(),
  bookingHeightCm: z.number().gt(0).max(250).optional().nullable(),
  bookingWeightKg: z.number().gt(0).max(250).optional().nullable(),
  maritalStatus: optionalTrimmedText(60),
  county: optionalTrimmedText(80),
  subCounty: optionalTrimmedText(80),
  ward: optionalTrimmedText(80),
  chuName: optionalTrimmedText(120),
  educationLevel: optionalTrimmedText(80),
  nextOfKinName: optionalTrimmedText(120),
  nextOfKinRelationship: optionalTrimmedText(60),
  nextOfKinPhone: optionalTrimmedText(30),
  surgicalHistory: optionalTrimmedText(500),
  hasDiabetes: z.boolean().optional().nullable(),
  hasHypertension: z.boolean().optional().nullable(),
  hasBloodTransfusion: z.boolean().optional().nullable(),
  hasTbHistory: z.boolean().optional().nullable(),
  hasMentalIllnessHistory: z.boolean().optional().nullable(),
  drugAllergies: optionalTrimmedText(300),
  otherAllergies: optionalTrimmedText(300),
  familyMultiplePregnancy: z.boolean().optional().nullable(),
  familyHistoryOther: optionalTrimmedText(300),
  preconceptionCare: z.boolean().optional().nullable(),
  preconceptionNotes: optionalTrimmedText(500),
  previousPregnancies: previousPregnanciesSchema,
  generalExam: optionalTrimmedText(500),
  bookingBpSystolic: z.number().int().min(40).max(300).optional().nullable(),
  bookingBpDiastolic: z.number().int().min(20).max(200).optional().nullable(),
  bookingPulseBpm: z.number().int().min(30).max(220).optional().nullable(),
  cvsExam: optionalTrimmedText(300),
  respiratoryExam: optionalTrimmedText(300),
  breastExam: optionalTrimmedText(300),
  abdominalExam: optionalTrimmedText(300),
  genitalExam: optionalTrimmedText(300),
  phq2Q1: z.number().int().min(0).max(3).optional().nullable(),
  phq2Q2: z.number().int().min(0).max(3).optional().nullable(),
  phq2Action: optionalTrimmedText(500),
});

export type MaternalBookingProfileFieldsInput = z.infer<
  typeof maternalBookingProfileFieldsSchema
>;

const URINALYSIS_CODE_SET = new Set<string>(URINALYSIS_FINDING_CODES);
const DANGER_STATE_SET = new Set<string>(DANGER_SIGN_STATES);

export function parseStoredUrinalysisFindings(
  raw: unknown,
): UrinalysisFindingCode[] | null {
  if (!Array.isArray(raw)) {
    return null;
  }
  const filtered = raw.filter(
    (item): item is UrinalysisFindingCode =>
      typeof item === "string" && URINALYSIS_CODE_SET.has(item),
  );
  return filtered.length > 0 ? filtered : null;
}

export function parseStoredDangerSigns(raw: unknown): DangerSignsMap | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return null;
  }
  const obj = raw as Record<string, unknown>;
  const hasAnyValid = DANGER_SIGN_CODES.some((code) => {
    const val = obj[code];
    return typeof val === "string" && DANGER_STATE_SET.has(val);
  });
  if (!hasAnyValid) {
    return null;
  }
  const result = {} as DangerSignsMap;
  for (const code of DANGER_SIGN_CODES) {
    const val = obj[code];
    result[code] =
      typeof val === "string" && DANGER_STATE_SET.has(val)
        ? (val as DangerSignState)
        : "NOT_ASSESSED";
  }
  return result;
}

export function parseStoredPreviousPregnancies(
  raw: unknown,
): PreviousPregnancyRow[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const parsed: PreviousPregnancyRow[] = [];
  for (const item of raw) {
    const result = previousPregnancyRowSchema.safeParse(item);
    if (result.success) {
      parsed.push(result.data);
    }
  }
  return parsed;
}

export function createEmptyDangerSignsMap(): DangerSignsMap {
  return {
    VAGINAL_BLEEDING: "NOT_ASSESSED",
    BREAKING_WATERS: "NOT_ASSESSED",
    CONVULSIONS: "NOT_ASSESSED",
    SEVERE_HEADACHE: "NOT_ASSESSED",
    SEVERE_ABDOMINAL_PAIN: "NOT_ASSESSED",
    REDUCED_FETAL_MOVEMENT: "NOT_ASSESSED",
    FEVER: "NOT_ASSESSED",
    SWELLING_FACE_HANDS: "NOT_ASSESSED",
    FOUL_DISCHARGE: "NOT_ASSESSED",
    UNUSUAL_TIREDNESS: "NOT_ASSESSED",
  };
}

export function parseGestationWeeks(
  recordedGestation: string | null | undefined,
): number | null {
  if (!recordedGestation) {
    return null;
  }
  const match = recordedGestation.trim().match(/^(\d{1,2})/);
  if (!match || !match[1]) {
    return null;
  }
  const weeks = Number.parseInt(match[1], 10);
  if (!Number.isFinite(weeks) || weeks < 0 || weeks > 42) {
    return null;
  }
  return weeks;
}

export interface SerializedMaternalBookingProfile {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  ancNumber: string | null;
  pncNumber: string | null;
  groupAnc: boolean | null;
  bookingHeightCm: number | null;
  bookingWeightKg: number | null;
  bookingBmi: number | null;
  maritalStatus: string | null;
  county: string | null;
  subCounty: string | null;
  ward: string | null;
  chuName: string | null;
  educationLevel: string | null;
  nextOfKinName: string | null;
  nextOfKinRelationship: string | null;
  nextOfKinPhone: string | null;
  surgicalHistory: string | null;
  hasDiabetes: boolean | null;
  hasHypertension: boolean | null;
  hasBloodTransfusion: boolean | null;
  hasTbHistory: boolean | null;
  hasMentalIllnessHistory: boolean | null;
  drugAllergies: string | null;
  otherAllergies: string | null;
  familyMultiplePregnancy: boolean | null;
  familyHistoryOther: string | null;
  preconceptionCare: boolean | null;
  preconceptionNotes: string | null;
  previousPregnancies: PreviousPregnancyRow[];
  generalExam: string | null;
  bookingBpSystolic: number | null;
  bookingBpDiastolic: number | null;
  bookingPulseBpm: number | null;
  cvsExam: string | null;
  respiratoryExam: string | null;
  breastExam: string | null;
  abdominalExam: string | null;
  genitalExam: string | null;
  phq2Q1: number | null;
  phq2Q2: number | null;
  phq2Score: number | null;
  phq2Action: string | null;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  eventDate: string;
  entryTimestamp: string;
}

export interface MaternalWeightPlotInputPoint {
  id: string;
  entryId: string;
  label: string;
  measuredDate: string;
  gestationWeeks: number | null;
  weightKg: number;
  isCurrent: boolean;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  origin: RecordOrigin;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
}

function isoDateToUtcDay(isoDate: string): number | null {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
    return null;
  }
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function weeksSinceLmp(
  lmpIso: string | null | undefined,
  eventIso: string,
): number | null {
  if (!lmpIso) return null;
  const lmpDay = isoDateToUtcDay(lmpIso);
  const eventDay = isoDateToUtcDay(eventIso);
  if (lmpDay === null || eventDay === null || eventDay < lmpDay) {
    return null;
  }
  const weeks = Math.floor((eventDay - lmpDay) / 7);
  return weeks >= 0 && weeks <= 42 ? weeks : null;
}

export function buildMaternalWeightPlotPoints(params: {
  bookingProfiles: ReadonlyArray<SerializedMaternalBookingProfile>;
  ancContacts: ReadonlyArray<{
    id: string;
    entryId: string;
    contactNumber: number;
    contactDate: string;
    recordedGestation: string | null;
    weightKg: number | null;
    isCurrent: boolean;
    predecessorEntryId: string | null;
    correctionReason: string | null;
    origin: RecordOrigin;
    clinicName: string | null;
    verificationStatus: VerificationStatus;
  }>;
  basisLmpDate: string | null;
  bookingLabel: string;
  contactPrefix: string;
}): MaternalWeightPlotInputPoint[] {
  const points: MaternalWeightPlotInputPoint[] = [];

  for (const profile of params.bookingProfiles) {
    if (profile.bookingWeightKg !== null) {
      points.push({
        id: profile.id,
        entryId: profile.entryId,
        label: params.bookingLabel,
        measuredDate: profile.eventDate,
        gestationWeeks: weeksSinceLmp(params.basisLmpDate, profile.eventDate),
        weightKg: profile.bookingWeightKg,
        isCurrent: profile.isCurrent,
        predecessorEntryId: profile.predecessorEntryId,
        correctionReason: profile.correctionReason,
        origin: profile.origin,
        clinicName: profile.clinicName,
        verificationStatus: profile.verificationStatus,
      });
    }
  }

  for (const contact of params.ancContacts) {
    if (contact.weightKg !== null) {
      points.push({
        id: contact.id,
        entryId: contact.entryId,
        label: `${params.contactPrefix} ${contact.contactNumber}`,
        measuredDate: contact.contactDate,
        gestationWeeks:
          parseGestationWeeks(contact.recordedGestation) ??
          weeksSinceLmp(params.basisLmpDate, contact.contactDate),
        weightKg: contact.weightKg,
        isCurrent: contact.isCurrent,
        predecessorEntryId: contact.predecessorEntryId,
        correctionReason: contact.correctionReason,
        origin: contact.origin,
        clinicName: contact.clinicName,
        verificationStatus: contact.verificationStatus,
      });
    }
  }

  return points.sort((a, b) => a.measuredDate.localeCompare(b.measuredDate));
}

// ============================================================================
// Phase 2: MOH216 (2025) Investigations (p.7), O-POCUS (p.11), Preventive (p.13)
// ============================================================================

export const ANTENATAL_INVESTIGATION_TYPES = [
  "HAEMOGLOBIN",
  "BLOOD_GROUP",
  "RHESUS_FACTOR",
  "ANTI_D",
  "URINALYSIS",
  "RBS",
  "OGTT_24_28",
  "MALARIA_TEST",
  "TB_SCREENING_ICF",
  "TB_IPT",
  "ULTRASOUND_FIRST_LT24",
  "ULTRASOUND_THIRD_TRIMESTER",
  "MATERNAL_HIV",
  "MATERNAL_SYPHILIS",
  "MATERNAL_HEPATITIS_B",
  "PARTNER_HIV",
  "PARTNER_SYPHILIS",
  "PARTNER_HEPATITIS_B",
  "OTHER",
] as const;

export type AntenatalInvestigationType =
  (typeof ANTENATAL_INVESTIGATION_TYPES)[number];

export const ANTENATAL_INVESTIGATION_LABELS: Record<
  AntenatalInvestigationType,
  string
> = {
  HAEMOGLOBIN: "Haemoglobin (Hb)",
  BLOOD_GROUP: "Blood group",
  RHESUS_FACTOR: "Rhesus factor",
  ANTI_D: "Anti-D prophylaxis",
  URINALYSIS: "Urinalysis",
  RBS: "Random blood sugar (RBS)",
  OGTT_24_28: "Oral glucose tolerance test (OGTT, 24–28 wks)",
  MALARIA_TEST: "Malaria test",
  TB_SCREENING_ICF: "TB screening (ICF)",
  TB_IPT: "TB preventive therapy (IPT)",
  ULTRASOUND_FIRST_LT24: "Obstetric ultrasound (< 24 wks)",
  ULTRASOUND_THIRD_TRIMESTER: "Obstetric ultrasound (3rd trimester)",
  MATERNAL_HIV: "Maternal HIV test",
  MATERNAL_SYPHILIS: "Maternal syphilis test",
  MATERNAL_HEPATITIS_B: "Maternal Hepatitis B test",
  PARTNER_HIV: "Partner HIV test",
  PARTNER_SYPHILIS: "Partner syphilis test",
  PARTNER_HEPATITIS_B: "Partner Hepatitis B test",
  OTHER: "Other investigation",
};

export const INVESTIGATION_RESULT_STATUSES = [
  "POSITIVE",
  "NEGATIVE",
  "REACTIVE",
  "NON_REACTIVE",
  "NORMAL",
  "ABNORMAL",
  "NOT_DONE",
  "INCONCLUSIVE",
  "PENDING",
] as const;

export type InvestigationResultStatus =
  (typeof INVESTIGATION_RESULT_STATUSES)[number];

export const INVESTIGATION_RESULT_STATUS_LABELS: Record<
  InvestigationResultStatus,
  string
> = {
  POSITIVE: "Positive",
  NEGATIVE: "Negative",
  REACTIVE: "Reactive",
  NON_REACTIVE: "Non-reactive",
  NORMAL: "Normal",
  ABNORMAL: "Abnormal",
  NOT_DONE: "Not done",
  INCONCLUSIVE: "Inconclusive",
  PENDING: "Pending",
};

const optionalIsoDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

export const antenatalInvestigationFieldsSchema = z.object({
  investigationType: z.enum(ANTENATAL_INVESTIGATION_TYPES),
  datePerformed: z.string().trim().min(1, "Enter the date performed."),
  resultValue: optionalTrimmedText(120),
  resultUnit: optionalTrimmedText(40),
  resultStatus: z.enum(INVESTIGATION_RESULT_STATUSES),
  facilityOrLab: optionalTrimmedText(160),
  contactNumber: z
    .number()
    .int()
    .min(ANC_MIN_CONTACT_NUMBER)
    .max(ANC_MAX_CONTACT_NUMBER)
    .optional()
    .nullable(),
  followUpAction: optionalTrimmedText(500),
  notes: optionalTrimmedText(1000),
});

export type AntenatalInvestigationFieldsInput = z.infer<
  typeof antenatalInvestigationFieldsSchema
>;

export const OPOCUS_FOLLOW_UP_OPTIONS = [
  "ROUTINE_ANC",
  "DIAGNOSTIC_ULTRASOUND",
  "HIGH_RISK_SPECIALIZED",
] as const;

export type OpocusFollowUpOption = (typeof OPOCUS_FOLLOW_UP_OPTIONS)[number];

export const OPOCUS_FOLLOW_UP_LABELS: Record<OpocusFollowUpOption, string> = {
  ROUTINE_ANC: "Continue routine ANC",
  DIAGNOSTIC_ULTRASOUND: "Refer for diagnostic Obstetric Ultrasound",
  HIGH_RISK_SPECIALIZED: "Refer for high-risk / specialized obstetric care",
};

export const opocusFindingFieldsSchema = z.object({
  trimester: z.number().int().min(1).max(3),
  examDate: z.string().trim().min(1, "Enter the examination date."),
  contactNumber: z
    .number()
    .int()
    .min(ANC_MIN_CONTACT_NUMBER)
    .max(ANC_MAX_CONTACT_NUMBER)
    .optional()
    .nullable(),
  singleFetusNormal: z.boolean().optional().nullable(),
  fetusCount: z.number().int().min(1).max(6).optional().nullable(),
  placentaFundalNormal: z.boolean().optional().nullable(),
  placentaLocation: optionalTrimmedText(120),
  presentationCephalicNormal: z.boolean().optional().nullable(),
  fetalPresentation: optionalTrimmedText(80),
  lieLongitudinalNormal: z.boolean().optional().nullable(),
  fetalLie: optionalTrimmedText(80),
  sdvpNormal: z.boolean().optional().nullable(),
  sdvpCm: z.number().gt(0).max(30).optional().nullable(),
  fhrNormal: z.boolean().optional().nullable(),
  fhrBpm: z.number().int().min(40).max(250).optional().nullable(),
  biometricsCorrelateNormal: z.boolean().optional().nullable(),
  followUpCare: z.enum(OPOCUS_FOLLOW_UP_OPTIONS),
  notes: optionalTrimmedText(1000),
});

export type OpocusFindingFieldsInput = z.infer<
  typeof opocusFindingFieldsSchema
>;

export function hasAbnormalOpocusFinding(finding: {
  singleFetusNormal?: boolean | null;
  placentaFundalNormal?: boolean | null;
  presentationCephalicNormal?: boolean | null;
  lieLongitudinalNormal?: boolean | null;
  sdvpNormal?: boolean | null;
  fhrNormal?: boolean | null;
  biometricsCorrelateNormal?: boolean | null;
}): boolean {
  return (
    finding.singleFetusNormal === false ||
    finding.placentaFundalNormal === false ||
    finding.presentationCephalicNormal === false ||
    finding.lieLongitudinalNormal === false ||
    finding.sdvpNormal === false ||
    finding.fhrNormal === false ||
    finding.biometricsCorrelateNormal === false
  );
}

export const PREVENTIVE_INTERVENTION_CATEGORIES = [
  "IFAS",
  "TD_IMMUNIZATION",
  "IPTP_SP",
  "LLIN",
  "DEWORMING",
  "OTHER_SUPPLEMENT",
] as const;

export type PreventiveInterventionCategory =
  (typeof PREVENTIVE_INTERVENTION_CATEGORIES)[number];

export const PREVENTIVE_INTERVENTION_CATEGORY_LABELS: Record<
  PreventiveInterventionCategory,
  string
> = {
  IFAS: "IFAS (Iron & Folic Acid)",
  TD_IMMUNIZATION: "Tetanus–Diphtheria (Td)",
  IPTP_SP: "Malaria IPTp-SP",
  LLIN: "Long-Lasting Insecticidal Net (LLIN)",
  DEWORMING: "Deworming",
  OTHER_SUPPLEMENT: "Other supplement / prophylaxis",
};

export interface IfasScheduleGuideEntry {
  contactLabel: string;
  gestationRange: string;
  tabletsGuide: number;
  notes: string;
}

export const IFAS_SCHEDULE_GUIDE: ReadonlyArray<IfasScheduleGuideEntry> = [
  {
    contactLabel: "Contact 1",
    gestationRange: "≤ 12 weeks",
    tabletsGuide: 56,
    notes: "1 tablet daily (60 mg elemental iron + 400 mcg folic acid)",
  },
  {
    contactLabel: "Contact 2",
    gestationRange: "20 weeks",
    tabletsGuide: 42,
    notes: "Continue 1 tablet daily",
  },
  {
    contactLabel: "Contact 3",
    gestationRange: "26 weeks",
    tabletsGuide: 28,
    notes: "Continue 1 tablet daily",
  },
  {
    contactLabel: "Contact 4",
    gestationRange: "30 weeks",
    tabletsGuide: 28,
    notes: "Continue 1 tablet daily",
  },
  {
    contactLabel: "Contact 5–8",
    gestationRange: "34–40 weeks",
    tabletsGuide: 14,
    notes: "Refill per visit interval (1 tablet daily)",
  },
];

export const preventiveInterventionFieldsSchema = z.object({
  category: z.enum(PREVENTIVE_INTERVENTION_CATEGORIES),
  itemName: z.string().trim().min(1, "Enter the item or intervention name.").max(160),
  doseNumber: z.number().int().min(1).max(12).optional().nullable(),
  contactNumber: z
    .number()
    .int()
    .min(ANC_MIN_CONTACT_NUMBER)
    .max(ANC_MAX_CONTACT_NUMBER)
    .optional()
    .nullable(),
  gestationWeeks: z.number().int().min(0).max(45).optional().nullable(),
  quantityDispensed: z.number().int().min(0).max(500).optional().nullable(),
  dosageInstructions: optionalTrimmedText(300),
  dateGiven: z.string().trim().min(1, "Enter the date given."),
  nextDueDate: optionalIsoDateString,
  continued: z.boolean().optional().nullable(),
  adherenceNotes: optionalTrimmedText(500),
});

export type PreventiveInterventionFieldsInput = z.infer<
  typeof preventiveInterventionFieldsSchema
>;

export interface SerializedAntenatalInvestigation {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  investigationType: AntenatalInvestigationType;
  datePerformed: string;
  resultValue: string | null;
  resultUnit: string | null;
  resultStatus: InvestigationResultStatus;
  facilityOrLab: string | null;
  contactNumber: number | null;
  followUpAction: string | null;
  notes: string | null;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

export interface SerializedOpocusFinding {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  trimester: number;
  examDate: string;
  contactNumber: number | null;
  singleFetusNormal: boolean | null;
  fetusCount: number | null;
  placentaFundalNormal: boolean | null;
  placentaLocation: string | null;
  presentationCephalicNormal: boolean | null;
  fetalPresentation: string | null;
  lieLongitudinalNormal: boolean | null;
  fetalLie: string | null;
  sdvpNormal: boolean | null;
  sdvpCm: number | null;
  fhrNormal: boolean | null;
  fhrBpm: number | null;
  biometricsCorrelateNormal: boolean | null;
  followUpCare: OpocusFollowUpOption;
  notes: string | null;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

export interface SerializedPreventiveIntervention {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  category: PreventiveInterventionCategory;
  itemName: string;
  doseNumber: number | null;
  contactNumber: number | null;
  gestationWeeks: number | null;
  quantityDispensed: number | null;
  dosageInstructions: string | null;
  dateGiven: string;
  nextDueDate: string | null;
  continued: boolean | null;
  adherenceNotes: string | null;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}
