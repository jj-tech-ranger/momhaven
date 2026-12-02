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
