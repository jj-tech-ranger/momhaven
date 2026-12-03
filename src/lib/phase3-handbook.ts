import { z } from "zod";
import type { RecordOrigin } from "@/generated/prisma/client";
import {
  ANC_MAX_CONTACT_NUMBER,
  ANC_MIN_CONTACT_NUMBER,
  computePhq2Score,
} from "@/lib/anc-handbook";
import type { VerificationStatus } from "@/lib/pregnancy";

export { computePhq2Score };

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

const optionalTrimmedText = (maxLen: number) =>
  z
    .string()
    .trim()
    .max(maxLen)
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null));

const optionalIsoDateString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((value) => (value && value.length > 0 ? value : null));

// ============================================================================
// 1. Serology / Maternal HIV & Viral Load Follow-Up (MOH216 Pages 8-9)
// ============================================================================

export const SEROLOGY_TIMEPOINTS = [
  "THIRD_TRIMESTER",
  "LABOUR_DELIVERY",
  "SIX_WEEKS_PN",
  "SIX_MONTHS_PN",
  "TWELVE_MONTHS_PN",
  "EIGHTEEN_MONTHS_PN",
  "TWENTY_FOUR_MONTHS_PN",
  "OTHER",
] as const;

export type SerologyTimepoint = (typeof SEROLOGY_TIMEPOINTS)[number];

export const SEROLOGY_TIMEPOINT_LABELS: Record<SerologyTimepoint, string> = {
  THIRD_TRIMESTER: "3rd Trimester",
  LABOUR_DELIVERY: "Labour & Delivery",
  SIX_WEEKS_PN: "6 Weeks Postnatal",
  SIX_MONTHS_PN: "6 Months Postnatal",
  TWELVE_MONTHS_PN: "12 Months Postnatal",
  EIGHTEEN_MONTHS_PN: "18 Months Postnatal",
  TWENTY_FOUR_MONTHS_PN: "24 Months Postnatal",
  OTHER: "Other timepoint",
};

export const SEROLOGY_RESULT_OPTIONS = [
  "REACTIVE",
  "NON_REACTIVE",
  "NOT_DONE",
] as const;

export type SerologyResultOption = (typeof SEROLOGY_RESULT_OPTIONS)[number];

export const SEROLOGY_RESULT_LABELS: Record<SerologyResultOption, string> = {
  REACTIVE: "Reactive",
  NON_REACTIVE: "Non-reactive",
  NOT_DONE: "Not done",
};

export const VIRAL_LOAD_STAGES = [
  "PRETREATMENT_OR_BASELINE",
  "THREE_MONTHS",
  "SIX_MONTHS",
  "REPEAT_SIX_MONTHS",
  "OTHER",
] as const;

export type ViralLoadStage = (typeof VIRAL_LOAD_STAGES)[number];

export const VIRAL_LOAD_STAGE_LABELS: Record<ViralLoadStage, string> = {
  PRETREATMENT_OR_BASELINE: "Pre-treatment / Baseline",
  THREE_MONTHS: "3 Months",
  SIX_MONTHS: "6 Months",
  REPEAT_SIX_MONTHS: "Repeat 6 Months",
  OTHER: "Other",
};

export const serologyFollowupFieldsSchema = z.object({
  timepoint: z.enum(SEROLOGY_TIMEPOINTS),
  testDate: z.string().trim().min(1, "Enter the test date."),
  hivResult: z.enum(SEROLOGY_RESULT_OPTIONS).optional().nullable(),
  syphilisResult: z.enum(SEROLOGY_RESULT_OPTIONS).optional().nullable(),
  hepatitisBResult: z.enum(SEROLOGY_RESULT_OPTIONS).optional().nullable(),
  prepEligibilityAssessed: z.boolean().optional().nullable(),
  dateTestedPositive: optionalIsoDateString,
  dateArtInitiated: optionalIsoDateString,
  artRegimen: optionalTrimmedText(160),
  viralLoadStage: z.enum(VIRAL_LOAD_STAGES).optional().nullable(),
  viralLoadDate: optionalIsoDateString,
  viralLoadResult: optionalTrimmedText(120),
  infantFeedingCounselled: z.boolean().optional().nullable(),
  exclusiveBfCounselled: z.boolean().optional().nullable(),
  earlyInitiationCounselled: z.boolean().optional().nullable(),
  notes: optionalTrimmedText(1000),
});

export type SerologyFollowupFieldsInput = z.infer<
  typeof serologyFollowupFieldsSchema
>;

// ============================================================================
// 2. Exposed Infant EID (MOH216 Pages 8-9, linked to ChildProfile)
// ============================================================================

export const EID_TEST_MILESTONES = [
  "BIRTH_DNA_PCR_1",
  "DNA_PCR_2_6_8_WKS",
  "DNA_PCR_3_6_MO",
  "DNA_PCR_4_12_MO",
  "FINAL_ANTIBODY_18_MO",
  "CONFIRMATORY_PCR",
] as const;

export type EidTestMilestone = (typeof EID_TEST_MILESTONES)[number];

export const EID_TEST_MILESTONE_LABELS: Record<EidTestMilestone, string> = {
  BIRTH_DNA_PCR_1: "Birth DNA PCR 1",
  DNA_PCR_2_6_8_WKS: "DNA PCR 2 (6–8 weeks)",
  DNA_PCR_3_6_MO: "DNA PCR 3 (6 months)",
  DNA_PCR_4_12_MO: "DNA PCR 4 (12 months)",
  FINAL_ANTIBODY_18_MO: "Final Antibody Test (18 months)",
  CONFIRMATORY_PCR: "Confirmatory PCR",
};

export const EID_RESULTS = [
  "POSITIVE",
  "NEGATIVE",
  "INDETERMINATE",
  "PENDING",
] as const;

export type EidResult = (typeof EID_RESULTS)[number];

export const EID_RESULT_LABELS: Record<EidResult, string> = {
  POSITIVE: "Positive",
  NEGATIVE: "Negative",
  INDETERMINATE: "Indeterminate",
  PENDING: "Pending",
};

export const EID_RISK_CATEGORIES = [
  "HIGH_RISK",
  "LOW_RISK",
  "NOT_ASSESSED",
] as const;

export type EidRiskCategory = (typeof EID_RISK_CATEGORIES)[number];

export const EID_RISK_CATEGORY_LABELS: Record<EidRiskCategory, string> = {
  HIGH_RISK: "High risk",
  LOW_RISK: "Low risk",
  NOT_ASSESSED: "Not assessed",
};

export const exposedInfantEidFieldsSchema = z.object({
  testMilestone: z.enum(EID_TEST_MILESTONES),
  sampleDate: z.string().trim().min(1, "Enter the sample date."),
  result: z.enum(EID_RESULTS),
  riskCategory: z.enum(EID_RISK_CATEGORIES).optional().nullable(),
  arvProphylaxisRegimen: optionalTrimmedText(160),
  ctxProphylaxisStarted: z.boolean().optional().nullable(),
  hepBBirthDoseGiven: z.boolean().optional().nullable(),
  hepBImmunoglobulinGiven: z.boolean().optional().nullable(),
  notes: optionalTrimmedText(1000),
});

export type ExposedInfantEidFieldsInput = z.infer<
  typeof exposedInfantEidFieldsSchema
>;

// ============================================================================
// 3. Confidential IPV Assessment (MOH216 Pages 10 & 24, Clinician-Only)
// ============================================================================

export const IPV_ENCOUNTER_CONTEXTS = ["ANC", "PNC"] as const;
export type IpvEncounterContext = (typeof IPV_ENCOUNTER_CONTEXTS)[number];

export const IPV_ENCOUNTER_CONTEXT_LABELS: Record<IpvEncounterContext, string> =
  {
    ANC: "Antenatal (ANC)",
    PNC: "Postnatal (PNC)",
  };

export const IPV_DISCLOSURE_STATUSES = [
  "DISCLOSED",
  "NO_DISCLOSURE",
  "DECLINED_TO_ANSWER",
  "NOT_ASSESSED",
] as const;

export type IpvDisclosureStatus = (typeof IPV_DISCLOSURE_STATUSES)[number];

export const IPV_DISCLOSURE_STATUS_LABELS: Record<IpvDisclosureStatus, string> =
  {
    DISCLOSED: "Disclosed",
    NO_DISCLOSURE: "No disclosure",
    DECLINED_TO_ANSWER: "Declined to answer",
    NOT_ASSESSED: "Not assessed",
  };

export const confidentialIpvFieldsSchema = z.object({
  encounterContext: z.enum(IPV_ENCOUNTER_CONTEXTS),
  contactNumber: z
    .number()
    .int()
    .min(ANC_MIN_CONTACT_NUMBER)
    .max(ANC_MAX_CONTACT_NUMBER)
    .optional()
    .nullable(),
  assessmentDate: z.string().trim().min(1, "Enter the assessment date."),
  screeningDone: z.boolean(),
  disclosureStatus: z.enum(IPV_DISCLOSURE_STATUSES),
  safetyPlanDiscussed: z.boolean().optional().nullable(),
  referralOffered: z.boolean().optional().nullable(),
  referralDetails: optionalTrimmedText(500),
  clinicianNotes: optionalTrimmedText(2000),
});

export type ConfidentialIpvFieldsInput = z.infer<
  typeof confidentialIpvFieldsSchema
>;

// ============================================================================
// 4. Childbirth / Delivery Record (MOH216 Page 15)
// ============================================================================

export const DELIVERY_TERM_STATUSES = ["PRETERM_LT37", "TERM_GTE37"] as const;
export type DeliveryTermStatus = (typeof DELIVERY_TERM_STATUSES)[number];

export const DELIVERY_TERM_STATUS_LABELS: Record<DeliveryTermStatus, string> = {
  PRETERM_LT37: "Preterm (< 37 weeks)",
  TERM_GTE37: "Term (≥ 37 weeks)",
};

export const DELIVERY_PLACES = ["HEALTH_FACILITY", "OUTSIDE_FACILITY"] as const;
export type DeliveryPlace = (typeof DELIVERY_PLACES)[number];

export const DELIVERY_PLACE_LABELS: Record<DeliveryPlace, string> = {
  HEALTH_FACILITY: "Health facility",
  OUTSIDE_FACILITY: "Outside facility",
};

export const DELIVERY_MODES = [
  "SVD",
  "CAESAREAN_SECTION",
  "ASSISTED_VAGINAL",
  "BREECH",
  "OTHER",
] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  SVD: "Spontaneous vaginal delivery (SVD)",
  CAESAREAN_SECTION: "Caesarean section",
  ASSISTED_VAGINAL: "Assisted vaginal delivery",
  BREECH: "Breech delivery",
  OTHER: "Other",
};

export const DELIVERY_COMPLICATIONS = [
  "PRE_ECLAMPSIA",
  "ECLAMPSIA",
  "PPH",
  "SEPSIS",
  "OBSTRUCTED_LABOUR",
] as const;
export type DeliveryComplicationCode = (typeof DELIVERY_COMPLICATIONS)[number];

export const DELIVERY_COMPLICATION_LABELS: Record<
  DeliveryComplicationCode,
  string
> = {
  PRE_ECLAMPSIA: "Pre-eclampsia",
  ECLAMPSIA: "Eclampsia",
  PPH: "Postpartum haemorrhage (PPH)",
  SEPSIS: "Sepsis",
  OBSTRUCTED_LABOUR: "Obstructed labour",
};

export const MOTHER_DELIVERY_DRUGS = [
  "OXYTOCIN_MISOPROSTOL",
  "CARBETOCIN",
  "TRANEXAMIC_ACID",
  "ANTI_D",
  "HAART",
] as const;
export type MotherDeliveryDrugCode = (typeof MOTHER_DELIVERY_DRUGS)[number];

export const MOTHER_DELIVERY_DRUG_LABELS: Record<
  MotherDeliveryDrugCode,
  string
> = {
  OXYTOCIN_MISOPROSTOL: "Oxytocin / Misoprostol",
  CARBETOCIN: "Carbetocin",
  TRANEXAMIC_ACID: "Tranexamic acid",
  ANTI_D: "Anti-D",
  HAART: "HAART",
};

export const DELIVERY_CADRES = [
  "NURSE",
  "MIDWIFE",
  "CLINICAL_OFFICER",
  "DOCTOR",
  "OTHER",
] as const;
export type DeliveryCadre = (typeof DELIVERY_CADRES)[number];

export const DELIVERY_CADRE_LABELS: Record<DeliveryCadre, string> = {
  NURSE: "Nurse",
  MIDWIFE: "Midwife",
  CLINICAL_OFFICER: "Clinical Officer",
  DOCTOR: "Doctor",
  OTHER: "Other",
};

export const BABY_DELIVERY_DRUGS = ["VIT_K", "TEO", "CHX_7_1"] as const;
export type BabyDeliveryDrugCode = (typeof BABY_DELIVERY_DRUGS)[number];

export const BABY_DELIVERY_DRUG_LABELS: Record<BabyDeliveryDrugCode, string> = {
  VIT_K: "Vitamin K",
  TEO: "Tetracycline eye ointment (TEO)",
  CHX_7_1: "Chlorhexidine 7.1% (CHX)",
};

export const deliveryRecordFieldsSchema = z.object({
  deliveryDate: z.string().trim().min(1, "Enter the delivery date."),
  deliveryTime: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? v : null))
    .refine(
      (v) => v === null || TIME_HH_MM_REGEX.test(v),
      "Enter a valid delivery time (HH:MM).",
    ),
  gestationWeeks: z.number().int().min(20).max(45).optional().nullable(),
  termStatus: z.enum(DELIVERY_TERM_STATUSES).optional().nullable(),
  placeOfChildbirth: z.enum(DELIVERY_PLACES),
  modeOfBirth: z.enum(DELIVERY_MODES),
  maternalCondition: optionalTrimmedText(300),
  bpSystolic: z.number().int().min(40).max(300).optional().nullable(),
  bpDiastolic: z.number().int().min(20).max(200).optional().nullable(),
  pulseBpm: z.number().int().min(30).max(220).optional().nullable(),
  temperatureC: z.number().min(32).max(43).optional().nullable(),
  complications: z
    .array(z.enum(DELIVERY_COMPLICATIONS))
    .max(DELIVERY_COMPLICATIONS.length)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? Array.from(new Set(v)) : null)),
  motherDrugsAdministered: z
    .array(z.enum(MOTHER_DELIVERY_DRUGS))
    .max(MOTHER_DELIVERY_DRUGS.length)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? Array.from(new Set(v)) : null)),
  motherOtherDrugs: optionalTrimmedText(300),
  postpartumFpGiven: z.boolean().optional().nullable(),
  conductedByCadre: z.enum(DELIVERY_CADRES).optional().nullable(),
  skinToSkinImmediate: z.boolean().optional().nullable(),
  breastfeedingWithin1Hr: z.boolean().optional().nullable(),
  apgar1Min: z.number().int().min(0).max(10).optional().nullable(),
  apgar5Min: z.number().int().min(0).max(10).optional().nullable(),
  apgar10Min: z.number().int().min(0).max(10).optional().nullable(),
  resuscitationDone: z.boolean().optional().nullable(),
  babyDrugsAdministered: z
    .array(z.enum(BABY_DELIVERY_DRUGS))
    .max(BABY_DELIVERY_DRUGS.length)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? Array.from(new Set(v)) : null)),
  birthLengthCm: z.number().gt(0).max(80).optional().nullable(),
  headCircumferenceCm: z.number().gt(0).max(60).optional().nullable(),
  delayedBathing24Hr: z.boolean().optional().nullable(),
  notes: optionalTrimmedText(1000),
});

export type DeliveryRecordFieldsInput = z.infer<
  typeof deliveryRecordFieldsSchema
>;

// ============================================================================
// 5. Maternal & Child Postnatal Visits (MOH216 Pages 24-26)
// ============================================================================

export const POSTNATAL_VISIT_TIMINGS = [
  "WITHIN_48_HOURS",
  "DAYS_3_TO_14",
  "WEEKS_4_TO_6",
  "MONTHS_4_TO_6",
  "OTHER",
] as const;

export type PostnatalVisitTiming = (typeof POSTNATAL_VISIT_TIMINGS)[number];

export const POSTNATAL_VISIT_TIMING_LABELS: Record<
  PostnatalVisitTiming,
  string
> = {
  WITHIN_48_HOURS: "Within 48 hours",
  DAYS_3_TO_14: "Days 3–14",
  WEEKS_4_TO_6: "Weeks 4–6",
  MONTHS_4_TO_6: "Months 4–6",
  OTHER: "Other postnatal visit",
};

export const FISTULA_RESULTS = [
  "NONE",
  "URINE",
  "FLATUS",
  "FECAL",
  "BOTH",
] as const;
export type FistulaResult = (typeof FISTULA_RESULTS)[number];

export const FISTULA_RESULT_LABELS: Record<FistulaResult, string> = {
  NONE: "None",
  URINE: "Urine",
  FLATUS: "Flatus",
  FECAL: "Fecal",
  BOTH: "Both",
};

export const CERVICAL_SCREENING_METHODS = ["HPV", "VIA", "PAP_SMEAR"] as const;
export type CervicalScreeningMethod =
  (typeof CERVICAL_SCREENING_METHODS)[number];

export const CERVICAL_SCREENING_METHOD_LABELS: Record<
  CervicalScreeningMethod,
  string
> = {
  HPV: "HPV DNA test",
  VIA: "VIA",
  PAP_SMEAR: "Pap smear",
};

export const maternalPostnatalFieldsSchema = z.object({
  visitTiming: z.enum(POSTNATAL_VISIT_TIMINGS),
  visitDate: z.string().trim().min(1, "Enter the visit date."),
  bpSystolic: z.number().int().min(40).max(300).optional().nullable(),
  bpDiastolic: z.number().int().min(20).max(200).optional().nullable(),
  temperatureC: z.number().min(32).max(43).optional().nullable(),
  pulseBpm: z.number().int().min(30).max(220).optional().nullable(),
  respiratoryRate: z.number().int().min(6).max(80).optional().nullable(),
  generalCondition: optionalTrimmedText(300),
  breastExam: optionalTrimmedText(300),
  csWoundStatus: optionalTrimmedText(200),
  sutureLineStatus: optionalTrimmedText(200),
  uterineInvolution: optionalTrimmedText(200),
  pelvicExam: optionalTrimmedText(300),
  episiotomyOrTear: optionalTrimmedText(200),
  fistulaScreened: z.boolean().optional().nullable(),
  fistulaResult: z.enum(FISTULA_RESULTS).optional().nullable(),
  lochiaNotes: optionalTrimmedText(300),
  haemoglobinGdl: z.number().gt(0).max(30).optional().nullable(),
  fpCounselled: z.boolean().optional().nullable(),
  fpMethod: optionalTrimmedText(120),
  cervicalCancerScreened: z.boolean().optional().nullable(),
  cervicalScreeningMethod: z
    .enum(CERVICAL_SCREENING_METHODS)
    .optional()
    .nullable(),
  cervicalScreeningResult: optionalTrimmedText(160),
  breastCancerExamResult: optionalTrimmedText(160),
  groupPncEnrolled: z.boolean().optional().nullable(),
  phq2Q1: z.number().int().min(0).max(3).optional().nullable(),
  phq2Q2: z.number().int().min(0).max(3).optional().nullable(),
  clinicalNotes: optionalTrimmedText(2000),
  nextVisitDate: optionalIsoDateString,
});

export type MaternalPostnatalFieldsInput = z.infer<
  typeof maternalPostnatalFieldsSchema
>;

export const CHILD_GENERAL_CONDITIONS = ["WELL", "UNWELL"] as const;
export type ChildGeneralCondition = (typeof CHILD_GENERAL_CONDITIONS)[number];

export const CHILD_GENERAL_CONDITION_LABELS: Record<
  ChildGeneralCondition,
  string
> = {
  WELL: "Well",
  UNWELL: "Unwell",
};

export const UMBILICAL_CORD_STATUSES = [
  "CLEAN_DRY",
  "BLEEDING",
  "INFECTED",
  "OTHER",
] as const;
export type UmbilicalCordStatus = (typeof UMBILICAL_CORD_STATUSES)[number];

export const UMBILICAL_CORD_STATUS_LABELS: Record<UmbilicalCordStatus, string> =
  {
    CLEAN_DRY: "Clean & dry",
    BLEEDING: "Bleeding",
    INFECTED: "Infected / foul discharge",
    OTHER: "Other",
  };

export const SICKLE_CELL_RESULTS = ["NORMAL", "ABNORMAL", "NOT_DONE"] as const;
export type SickleCellResult = (typeof SICKLE_CELL_RESULTS)[number];

export const SICKLE_CELL_RESULT_LABELS: Record<SickleCellResult, string> = {
  NORMAL: "Normal",
  ABNORMAL: "Abnormal",
  NOT_DONE: "Not done",
};

export const PRETERM_SUPPLEMENT_CODES = [
  "IRON_DROPS",
  "MULTIVITAMINS",
  "VITAMIN_D",
  "FOLIC_ACID",
  "CALCIUM_PHOSPHATE",
] as const;
export type PretermSupplementCode = (typeof PRETERM_SUPPLEMENT_CODES)[number];

export const PRETERM_SUPPLEMENT_LABELS: Record<PretermSupplementCode, string> =
  {
    IRON_DROPS: "Iron drops",
    MULTIVITAMINS: "Multivitamins",
    VITAMIN_D: "Vitamin D",
    FOLIC_ACID: "Folic acid",
    CALCIUM_PHOSPHATE: "Calcium / Phosphate",
  };

export const childPostnatalFieldsSchema = z.object({
  visitTiming: z.enum(POSTNATAL_VISIT_TIMINGS),
  visitDate: z.string().trim().min(1, "Enter the visit date."),
  generalCondition: z.enum(CHILD_GENERAL_CONDITIONS).optional().nullable(),
  temperatureC: z.number().min(32).max(43).optional().nullable(),
  respiratoryRate: z.number().int().min(10).max(140).optional().nullable(),
  oxygenSaturationPct: z.number().int().min(50).max(100).optional().nullable(),
  pallorPresent: z.boolean().optional().nullable(),
  jaundicePresent: z.boolean().optional().nullable(),
  dehydrationPresent: z.boolean().optional().nullable(),
  wetDiapersPerDay: z.number().int().min(0).max(30).optional().nullable(),
  exclusiveBreastfeeding: z.boolean().optional().nullable(),
  bfPositioningCorrect: z.boolean().optional().nullable(),
  bfAttachmentGood: z.boolean().optional().nullable(),
  unableToBreastfeed: z.boolean().optional().nullable(),
  otherFeedsBefore6Mo: z.boolean().optional().nullable(),
  umbilicalCordStatus: z.enum(UMBILICAL_CORD_STATUSES).optional().nullable(),
  sleepProblems: z.boolean().optional().nullable(),
  irritable: z.boolean().optional().nullable(),
  lethargy: z.boolean().optional().nullable(),
  immunizationStarted: z.boolean().optional().nullable(),
  pretermSupplements: z
    .array(z.enum(PRETERM_SUPPLEMENT_CODES))
    .max(PRETERM_SUPPLEMENT_CODES.length)
    .optional()
    .nullable()
    .transform((v) => (v && v.length > 0 ? Array.from(new Set(v)) : null)),
  sickleCellScreening: z.enum(SICKLE_CELL_RESULTS).optional().nullable(),
  clinicalNotes: optionalTrimmedText(2000),
  nextVisitDate: optionalIsoDateString,
});

export type ChildPostnatalFieldsInput = z.infer<
  typeof childPostnatalFieldsSchema
>;

// ============================================================================
// JSON Parsers (strict, zero any)
// ============================================================================

function parseStringCodeArray<T extends string>(
  raw: unknown,
  allowed: ReadonlyArray<T>,
): T[] | null {
  if (!Array.isArray(raw)) return null;
  const set = new Set<string>(allowed);
  const filtered = raw.filter(
    (item): item is T => typeof item === "string" && set.has(item),
  );
  return filtered.length > 0 ? filtered : null;
}

export function parseDeliveryComplications(
  raw: unknown,
): DeliveryComplicationCode[] | null {
  return parseStringCodeArray(raw, DELIVERY_COMPLICATIONS);
}

export function parseMotherDeliveryDrugs(
  raw: unknown,
): MotherDeliveryDrugCode[] | null {
  return parseStringCodeArray(raw, MOTHER_DELIVERY_DRUGS);
}

export function parseBabyDeliveryDrugs(
  raw: unknown,
): BabyDeliveryDrugCode[] | null {
  return parseStringCodeArray(raw, BABY_DELIVERY_DRUGS);
}

export function parsePretermSupplements(
  raw: unknown,
): PretermSupplementCode[] | null {
  return parseStringCodeArray(raw, PRETERM_SUPPLEMENT_CODES);
}

// ============================================================================
// Serialized Interfaces
// ============================================================================

export interface SerializedProvenanceMeta {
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

export interface SerializedSerologyFollowup extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  timepoint: SerologyTimepoint;
  testDate: string;
  hivResult: SerologyResultOption | null;
  syphilisResult: SerologyResultOption | null;
  hepatitisBResult: SerologyResultOption | null;
  prepEligibilityAssessed: boolean | null;
  dateTestedPositive: string | null;
  dateArtInitiated: string | null;
  artRegimen: string | null;
  viralLoadStage: ViralLoadStage | null;
  viralLoadDate: string | null;
  viralLoadResult: string | null;
  infantFeedingCounselled: boolean | null;
  exclusiveBfCounselled: boolean | null;
  earlyInitiationCounselled: boolean | null;
  notes: string | null;
}

export interface SerializedExposedInfantEid extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  childId: string;
  isCurrent: boolean;
  testMilestone: EidTestMilestone;
  sampleDate: string;
  result: EidResult;
  riskCategory: EidRiskCategory | null;
  arvProphylaxisRegimen: string | null;
  ctxProphylaxisStarted: boolean | null;
  hepBBirthDoseGiven: boolean | null;
  hepBImmunoglobulinGiven: boolean | null;
  notes: string | null;
}

export interface SerializedConfidentialIpvAssessment
  extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  encounterContext: IpvEncounterContext;
  contactNumber: number | null;
  assessmentDate: string;
  screeningDone: boolean;
  disclosureStatus: IpvDisclosureStatus;
  safetyPlanDiscussed: boolean | null;
  referralOffered: boolean | null;
  referralDetails: string | null;
  clinicianNotes: string | null;
}

export interface SerializedDeliveryRecord extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  deliveryDate: string;
  deliveryTime: string | null;
  gestationWeeks: number | null;
  termStatus: DeliveryTermStatus | null;
  placeOfChildbirth: DeliveryPlace;
  modeOfBirth: DeliveryMode;
  maternalCondition: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  pulseBpm: number | null;
  temperatureC: number | null;
  complications: DeliveryComplicationCode[] | null;
  motherDrugsAdministered: MotherDeliveryDrugCode[] | null;
  motherOtherDrugs: string | null;
  postpartumFpGiven: boolean | null;
  conductedByCadre: DeliveryCadre | null;
  skinToSkinImmediate: boolean | null;
  breastfeedingWithin1Hr: boolean | null;
  apgar1Min: number | null;
  apgar5Min: number | null;
  apgar10Min: number | null;
  resuscitationDone: boolean | null;
  babyDrugsAdministered: BabyDeliveryDrugCode[] | null;
  birthLengthCm: number | null;
  headCircumferenceCm: number | null;
  delayedBathing24Hr: boolean | null;
  notes: string | null;
}

export interface SerializedMaternalPostnatalVisit
  extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  pregnancyId: string;
  isCurrent: boolean;
  visitTiming: PostnatalVisitTiming;
  visitDate: string;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  temperatureC: number | null;
  pulseBpm: number | null;
  respiratoryRate: number | null;
  generalCondition: string | null;
  breastExam: string | null;
  csWoundStatus: string | null;
  sutureLineStatus: string | null;
  uterineInvolution: string | null;
  pelvicExam: string | null;
  episiotomyOrTear: string | null;
  fistulaScreened: boolean | null;
  fistulaResult: FistulaResult | null;
  lochiaNotes: string | null;
  haemoglobinGdl: number | null;
  fpCounselled: boolean | null;
  fpMethod: string | null;
  cervicalCancerScreened: boolean | null;
  cervicalScreeningMethod: CervicalScreeningMethod | null;
  cervicalScreeningResult: string | null;
  breastCancerExamResult: string | null;
  groupPncEnrolled: boolean | null;
  phq2Q1: number | null;
  phq2Q2: number | null;
  phq2Score: number | null;
  clinicalNotes: string | null;
  nextVisitDate: string | null;
}

export interface SerializedChildPostnatalVisit
  extends SerializedProvenanceMeta {
  id: string;
  entryId: string;
  childId: string;
  isCurrent: boolean;
  visitTiming: PostnatalVisitTiming;
  visitDate: string;
  generalCondition: ChildGeneralCondition | null;
  temperatureC: number | null;
  respiratoryRate: number | null;
  oxygenSaturationPct: number | null;
  pallorPresent: boolean | null;
  jaundicePresent: boolean | null;
  dehydrationPresent: boolean | null;
  wetDiapersPerDay: number | null;
  exclusiveBreastfeeding: boolean | null;
  bfPositioningCorrect: boolean | null;
  bfAttachmentGood: boolean | null;
  unableToBreastfeed: boolean | null;
  otherFeedsBefore6Mo: boolean | null;
  umbilicalCordStatus: UmbilicalCordStatus | null;
  sleepProblems: boolean | null;
  irritable: boolean | null;
  lethargy: boolean | null;
  immunizationStarted: boolean | null;
  pretermSupplements: PretermSupplementCode[] | null;
  sickleCellScreening: SickleCellResult | null;
  clinicalNotes: string | null;
  nextVisitDate: string | null;
}
