"use client";

import {
  ChevronDown,
  ChevronUp,
  PencilLine,
  Plus,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ClinicCorrectionRequestControl,
  ProvenancePills,
} from "@/components/ClinicalProvenanceControls";
import type { ChildSex } from "@/generated/prisma/client";
import {
  computeBmi,
  computePhq2Score,
  PHQ2_SCORE_VALUES,
  type PreviousPregnancyRow,
  type SerializedMaternalBookingProfile,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";

interface PrevPregnancyDraft {
  key: number;
  order: string;
  year: string;
  ancVisits: string;
  placeOfBirth: string;
  rhesusAntiD: string;
  gestationWeeks: string;
  modeOfBirth: string;
  birthWeightGrams: string;
  sex: string;
  outcome: string;
  complications: string;
}

export interface BookingProfileDraft {
  bookingDate: string;
  ancNumber: string;
  pncNumber: string;
  groupAnc: string;
  bookingHeightCm: string;
  bookingWeightKg: string;
  maritalStatus: string;
  county: string;
  subCounty: string;
  ward: string;
  chuName: string;
  educationLevel: string;
  nextOfKinName: string;
  nextOfKinRelationship: string;
  nextOfKinPhone: string;
  surgicalHistory: string;
  hasDiabetes: string;
  hasHypertension: string;
  hasBloodTransfusion: string;
  hasTbHistory: string;
  hasMentalIllnessHistory: string;
  drugAllergies: string;
  otherAllergies: string;
  familyMultiplePregnancy: string;
  familyHistoryOther: string;
  preconceptionCare: string;
  preconceptionNotes: string;
  previousPregnancies: PrevPregnancyDraft[];
  generalExam: string;
  bookingBpSystolic: string;
  bookingBpDiastolic: string;
  bookingPulseBpm: string;
  cvsExam: string;
  respiratoryExam: string;
  breastExam: string;
  abdominalExam: string;
  genitalExam: string;
  phq2Q1: string;
  phq2Q2: string;
  phq2Action: string;
}

function boolToStr(val: boolean | null): string {
  if (val === true) return "true";
  if (val === false) return "false";
  return "";
}

function strToBool(val: string): boolean | null {
  if (val === "true") return true;
  if (val === "false") return false;
  return null;
}

function strToNum(val: string): number | null {
  const trimmed = val.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function strToInt(val: string): number | null {
  const n = strToNum(val);
  return n !== null ? Math.trunc(n) : null;
}

function strOrNull(val: string): string | null {
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function createEmptyBookingProfileDraft(): BookingProfileDraft {
  return {
    bookingDate: "",
    ancNumber: "",
    pncNumber: "",
    groupAnc: "",
    bookingHeightCm: "",
    bookingWeightKg: "",
    maritalStatus: "",
    county: "",
    subCounty: "",
    ward: "",
    chuName: "",
    educationLevel: "",
    nextOfKinName: "",
    nextOfKinRelationship: "",
    nextOfKinPhone: "",
    surgicalHistory: "",
    hasDiabetes: "",
    hasHypertension: "",
    hasBloodTransfusion: "",
    hasTbHistory: "",
    hasMentalIllnessHistory: "",
    drugAllergies: "",
    otherAllergies: "",
    familyMultiplePregnancy: "",
    familyHistoryOther: "",
    preconceptionCare: "",
    preconceptionNotes: "",
    previousPregnancies: [],
    generalExam: "",
    bookingBpSystolic: "",
    bookingBpDiastolic: "",
    bookingPulseBpm: "",
    cvsExam: "",
    respiratoryExam: "",
    breastExam: "",
    abdominalExam: "",
    genitalExam: "",
    phq2Q1: "",
    phq2Q2: "",
    phq2Action: "",
  };
}

export function bookingDraftFromProfile(
  profile: SerializedMaternalBookingProfile,
): BookingProfileDraft {
  return {
    bookingDate: profile.eventDate,
    ancNumber: profile.ancNumber ?? "",
    pncNumber: profile.pncNumber ?? "",
    groupAnc: boolToStr(profile.groupAnc),
    bookingHeightCm:
      profile.bookingHeightCm !== null ? String(profile.bookingHeightCm) : "",
    bookingWeightKg:
      profile.bookingWeightKg !== null ? String(profile.bookingWeightKg) : "",
    maritalStatus: profile.maritalStatus ?? "",
    county: profile.county ?? "",
    subCounty: profile.subCounty ?? "",
    ward: profile.ward ?? "",
    chuName: profile.chuName ?? "",
    educationLevel: profile.educationLevel ?? "",
    nextOfKinName: profile.nextOfKinName ?? "",
    nextOfKinRelationship: profile.nextOfKinRelationship ?? "",
    nextOfKinPhone: profile.nextOfKinPhone ?? "",
    surgicalHistory: profile.surgicalHistory ?? "",
    hasDiabetes: boolToStr(profile.hasDiabetes),
    hasHypertension: boolToStr(profile.hasHypertension),
    hasBloodTransfusion: boolToStr(profile.hasBloodTransfusion),
    hasTbHistory: boolToStr(profile.hasTbHistory),
    hasMentalIllnessHistory: boolToStr(profile.hasMentalIllnessHistory),
    drugAllergies: profile.drugAllergies ?? "",
    otherAllergies: profile.otherAllergies ?? "",
    familyMultiplePregnancy: boolToStr(profile.familyMultiplePregnancy),
    familyHistoryOther: profile.familyHistoryOther ?? "",
    preconceptionCare: boolToStr(profile.preconceptionCare),
    preconceptionNotes: profile.preconceptionNotes ?? "",
    previousPregnancies: profile.previousPregnancies.map((row, idx) => ({
      key: idx + 1,
      order: String(row.order),
      year: row.year !== null && row.year !== undefined ? String(row.year) : "",
      ancVisits:
        row.ancVisits !== null && row.ancVisits !== undefined
          ? String(row.ancVisits)
          : "",
      placeOfBirth: row.placeOfBirth ?? "",
      rhesusAntiD: row.rhesusAntiD ?? "",
      gestationWeeks:
        row.gestationWeeks !== null && row.gestationWeeks !== undefined
          ? String(row.gestationWeeks)
          : "",
      modeOfBirth: row.modeOfBirth ?? "",
      birthWeightGrams:
        row.birthWeightGrams !== null && row.birthWeightGrams !== undefined
          ? String(row.birthWeightGrams)
          : "",
      sex: row.sex ?? "",
      outcome: row.outcome ?? "",
      complications: row.complications ?? "",
    })),
    generalExam: profile.generalExam ?? "",
    bookingBpSystolic:
      profile.bookingBpSystolic !== null
        ? String(profile.bookingBpSystolic)
        : "",
    bookingBpDiastolic:
      profile.bookingBpDiastolic !== null
        ? String(profile.bookingBpDiastolic)
        : "",
    bookingPulseBpm:
      profile.bookingPulseBpm !== null ? String(profile.bookingPulseBpm) : "",
    cvsExam: profile.cvsExam ?? "",
    respiratoryExam: profile.respiratoryExam ?? "",
    breastExam: profile.breastExam ?? "",
    abdominalExam: profile.abdominalExam ?? "",
    genitalExam: profile.genitalExam ?? "",
    phq2Q1: profile.phq2Q1 !== null ? String(profile.phq2Q1) : "",
    phq2Q2: profile.phq2Q2 !== null ? String(profile.phq2Q2) : "",
    phq2Action: profile.phq2Action ?? "",
  };
}

export function serializeBookingProfileDraft(draft: BookingProfileDraft) {
  const previousPregnancies: PreviousPregnancyRow[] =
    draft.previousPregnancies.map((row, idx) => ({
      order: strToInt(row.order) ?? idx + 1,
      year: strToInt(row.year),
      ancVisits: strToInt(row.ancVisits),
      placeOfBirth: strOrNull(row.placeOfBirth),
      rhesusAntiD: strOrNull(row.rhesusAntiD),
      gestationWeeks: strToInt(row.gestationWeeks),
      modeOfBirth: strOrNull(row.modeOfBirth),
      birthWeightGrams: strToInt(row.birthWeightGrams),
      sex:
        row.sex === "FEMALE" || row.sex === "MALE" || row.sex === "UNSPECIFIED"
          ? (row.sex as ChildSex)
          : null,
      outcome: strOrNull(row.outcome),
      complications: strOrNull(row.complications),
    }));

  return {
    bookingDate: strOrNull(draft.bookingDate),
    ancNumber: strOrNull(draft.ancNumber),
    pncNumber: strOrNull(draft.pncNumber),
    groupAnc: strToBool(draft.groupAnc),
    bookingHeightCm: strToNum(draft.bookingHeightCm),
    bookingWeightKg: strToNum(draft.bookingWeightKg),
    maritalStatus: strOrNull(draft.maritalStatus),
    county: strOrNull(draft.county),
    subCounty: strOrNull(draft.subCounty),
    ward: strOrNull(draft.ward),
    chuName: strOrNull(draft.chuName),
    educationLevel: strOrNull(draft.educationLevel),
    nextOfKinName: strOrNull(draft.nextOfKinName),
    nextOfKinRelationship: strOrNull(draft.nextOfKinRelationship),
    nextOfKinPhone: strOrNull(draft.nextOfKinPhone),
    surgicalHistory: strOrNull(draft.surgicalHistory),
    hasDiabetes: strToBool(draft.hasDiabetes),
    hasHypertension: strToBool(draft.hasHypertension),
    hasBloodTransfusion: strToBool(draft.hasBloodTransfusion),
    hasTbHistory: strToBool(draft.hasTbHistory),
    hasMentalIllnessHistory: strToBool(draft.hasMentalIllnessHistory),
    drugAllergies: strOrNull(draft.drugAllergies),
    otherAllergies: strOrNull(draft.otherAllergies),
    familyMultiplePregnancy: strToBool(draft.familyMultiplePregnancy),
    familyHistoryOther: strOrNull(draft.familyHistoryOther),
    preconceptionCare: strToBool(draft.preconceptionCare),
    preconceptionNotes: strOrNull(draft.preconceptionNotes),
    previousPregnancies:
      previousPregnancies.length > 0 ? previousPregnancies : null,
    generalExam: strOrNull(draft.generalExam),
    bookingBpSystolic: strToInt(draft.bookingBpSystolic),
    bookingBpDiastolic: strToInt(draft.bookingBpDiastolic),
    bookingPulseBpm: strToInt(draft.bookingPulseBpm),
    cvsExam: strOrNull(draft.cvsExam),
    respiratoryExam: strOrNull(draft.respiratoryExam),
    breastExam: strOrNull(draft.breastExam),
    abdominalExam: strOrNull(draft.abdominalExam),
    genitalExam: strOrNull(draft.genitalExam),
    phq2Q1: strToInt(draft.phq2Q1),
    phq2Q2: strToInt(draft.phq2Q2),
    phq2Action: strOrNull(draft.phq2Action),
  };
}

function formatBoolValue(val: boolean | null): string {
  if (val === true) return en.clinicClinical.ancFields.yesOption;
  if (val === false) return en.clinicClinical.ancFields.noOption;
  return en.clinicClinical.notRecorded;
}

interface BookingProfileFormFieldsProps {
  idPrefix: string;
  draft: BookingProfileDraft;
  onChange: (next: BookingProfileDraft) => void;
  saving: boolean;
  submitLabel: string;
  savingLabel: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onCancel: () => void;
  isCorrection?: boolean;
  correctionReason?: string;
  onCorrectionReasonChange?: (val: string) => void;
}

export function MaternalBookingProfileForm({
  idPrefix,
  draft,
  onChange,
  saving,
  submitLabel,
  savingLabel,
  onSubmit,
  onCancel,
  isCorrection = false,
  correctionReason = "",
  onCorrectionReasonChange,
}: BookingProfileFormFieldsProps) {
  const [openBooking, setOpenBooking] = useState(true);
  const [openHistory, setOpenHistory] = useState(false);
  const [openExam, setOpenExam] = useState(false);
  const [nextRowKey, setNextRowKey] = useState(
    draft.previousPregnancies.length + 1,
  );

  const bp = en.clinicClinical.bookingProfile;
  const f = en.clinicClinical.ancFields;

  const liveBmi = computeBmi(
    strToNum(draft.bookingWeightKg),
    strToNum(draft.bookingHeightCm),
  );
  const livePhq2 = computePhq2Score(
    strToInt(draft.phq2Q1),
    strToInt(draft.phq2Q2),
  );

  function addPrevRow() {
    const orderNum = draft.previousPregnancies.length + 1;
    onChange({
      ...draft,
      previousPregnancies: [
        ...draft.previousPregnancies,
        {
          key: nextRowKey,
          order: String(orderNum),
          year: "",
          ancVisits: "",
          placeOfBirth: "",
          rhesusAntiD: "",
          gestationWeeks: "",
          modeOfBirth: "",
          birthWeightGrams: "",
          sex: "",
          outcome: "",
          complications: "",
        },
      ],
    });
    setNextRowKey((k) => k + 1);
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
    >
      {/* Subsection A: Booking & Registration Info */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white">
        <button
          type="button"
          onClick={() => setOpenBooking((p) => !p)}
          aria-expanded={openBooking}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[var(--brand-plum)]"
        >
          <span>{bp.sectionBookingTitle}</span>
          {openBooking ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {openBooking ? (
          <div className="grid gap-3 border-t border-[#230A49]/10 p-4 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${idPrefix}-date`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.bookingDateLabel}
              </label>
              <input
                id={`${idPrefix}-date`}
                type="date"
                value={draft.bookingDate}
                onChange={(e) =>
                  onChange({ ...draft, bookingDate: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-anc-no`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.ancNumberLabel}
              </label>
              <input
                id={`${idPrefix}-anc-no`}
                type="text"
                value={draft.ancNumber}
                onChange={(e) =>
                  onChange({ ...draft, ancNumber: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-pnc-no`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.pncNumberLabel}
              </label>
              <input
                id={`${idPrefix}-pnc-no`}
                type="text"
                value={draft.pncNumber}
                onChange={(e) =>
                  onChange({ ...draft, pncNumber: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-group-anc`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.groupAncLabel}
              </label>
              <select
                id={`${idPrefix}-group-anc`}
                value={draft.groupAnc}
                onChange={(e) =>
                  onChange({ ...draft, groupAnc: e.target.value })
                }
                className="mh-input mt-1"
              >
                <option value="">{f.unsetOption}</option>
                <option value="true">{f.yesOption}</option>
                <option value="false">{f.noOption}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-height`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.heightCmLabel}
              </label>
              <input
                id={`${idPrefix}-height`}
                type="number"
                step="0.1"
                value={draft.bookingHeightCm}
                onChange={(e) =>
                  onChange({ ...draft, bookingHeightCm: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-weight`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.weightKgLabel}
              </label>
              <input
                id={`${idPrefix}-weight`}
                type="number"
                step="0.1"
                value={draft.bookingWeightKg}
                onChange={(e) =>
                  onChange({ ...draft, bookingWeightKg: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div className="flex items-center rounded-xl bg-[var(--surface-lilac)]/70 px-3 py-2 text-xs sm:col-span-3">
              <span className="font-semibold text-[var(--brand-plum)]">
                {bp.bmiPreviewLabel}:{" "}
              </span>
              <span className="ml-1.5 font-bold text-[var(--text-charcoal)]">
                {liveBmi !== null
                  ? `${liveBmi.toFixed(1)} kg/m²`
                  : en.clinicClinical.notRecorded}
              </span>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-marital`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.maritalStatusLabel}
              </label>
              <input
                id={`${idPrefix}-marital`}
                type="text"
                value={draft.maritalStatus}
                onChange={(e) =>
                  onChange({ ...draft, maritalStatus: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-edu`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.educationLevelLabel}
              </label>
              <input
                id={`${idPrefix}-edu`}
                type="text"
                value={draft.educationLevel}
                onChange={(e) =>
                  onChange({ ...draft, educationLevel: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-county`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.countyLabel}
              </label>
              <input
                id={`${idPrefix}-county`}
                type="text"
                value={draft.county}
                onChange={(e) => onChange({ ...draft, county: e.target.value })}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-subcounty`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.subCountyLabel}
              </label>
              <input
                id={`${idPrefix}-subcounty`}
                type="text"
                value={draft.subCounty}
                onChange={(e) =>
                  onChange({ ...draft, subCounty: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-ward`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.wardLabel}
              </label>
              <input
                id={`${idPrefix}-ward`}
                type="text"
                value={draft.ward}
                onChange={(e) => onChange({ ...draft, ward: e.target.value })}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-chu`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.chuNameLabel}
              </label>
              <input
                id={`${idPrefix}-chu`}
                type="text"
                value={draft.chuName}
                onChange={(e) =>
                  onChange({ ...draft, chuName: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-nok-name`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.nextOfKinNameLabel}
              </label>
              <input
                id={`${idPrefix}-nok-name`}
                type="text"
                value={draft.nextOfKinName}
                onChange={(e) =>
                  onChange({ ...draft, nextOfKinName: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-nok-rel`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.nextOfKinRelationshipLabel}
              </label>
              <input
                id={`${idPrefix}-nok-rel`}
                type="text"
                value={draft.nextOfKinRelationship}
                onChange={(e) =>
                  onChange({ ...draft, nextOfKinRelationship: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-nok-phone`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {bp.nextOfKinPhoneLabel}
              </label>
              <input
                id={`${idPrefix}-nok-phone`}
                type="text"
                value={draft.nextOfKinPhone}
                onChange={(e) =>
                  onChange({ ...draft, nextOfKinPhone: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
          </div>
        ) : null}
      </div>

      {/* Subsection B: Medical, Surgical, Allergies, Preconception & Prior Pregnancies */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white">
        <button
          type="button"
          onClick={() => setOpenHistory((p) => !p)}
          aria-expanded={openHistory}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[var(--brand-plum)]"
        >
          <span>{bp.sectionHistoryTitle}</span>
          {openHistory ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {openHistory ? (
          <div className="space-y-4 border-t border-[#230A49]/10 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              {(
                [
                  ["hasDiabetes", bp.hasDiabetesLabel],
                  ["hasHypertension", bp.hasHypertensionLabel],
                  ["hasBloodTransfusion", bp.hasBloodTransfusionLabel],
                  ["hasTbHistory", bp.hasTbHistoryLabel],
                  ["hasMentalIllnessHistory", bp.hasMentalIllnessHistoryLabel],
                  ["familyMultiplePregnancy", bp.familyMultiplePregnancyLabel],
                  ["preconceptionCare", bp.preconceptionCareLabel],
                ] as const
              ).map(([fieldKey, label]) => (
                <div key={fieldKey}>
                  <label
                    htmlFor={`${idPrefix}-${fieldKey}`}
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {label}
                  </label>
                  <select
                    id={`${idPrefix}-${fieldKey}`}
                    value={draft[fieldKey]}
                    onChange={(e) =>
                      onChange({ ...draft, [fieldKey]: e.target.value })
                    }
                    className="mh-input mt-1"
                  >
                    <option value="">{f.unsetOption}</option>
                    <option value="true">{f.yesOption}</option>
                    <option value="false">{f.noOption}</option>
                  </select>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={`${idPrefix}-surg`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.surgicalHistoryLabel}
                </label>
                <input
                  id={`${idPrefix}-surg`}
                  type="text"
                  value={draft.surgicalHistory}
                  onChange={(e) =>
                    onChange({ ...draft, surgicalHistory: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-drug-allergy`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.drugAllergiesLabel}
                </label>
                <input
                  id={`${idPrefix}-drug-allergy`}
                  type="text"
                  value={draft.drugAllergies}
                  onChange={(e) =>
                    onChange({ ...draft, drugAllergies: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-other-allergy`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.otherAllergiesLabel}
                </label>
                <input
                  id={`${idPrefix}-other-allergy`}
                  type="text"
                  value={draft.otherAllergies}
                  onChange={(e) =>
                    onChange({ ...draft, otherAllergies: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-fam-other`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.familyHistoryOtherLabel}
                </label>
                <input
                  id={`${idPrefix}-fam-other`}
                  type="text"
                  value={draft.familyHistoryOther}
                  onChange={(e) =>
                    onChange({ ...draft, familyHistoryOther: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor={`${idPrefix}-precon-notes`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.preconceptionNotesLabel}
                </label>
                <input
                  id={`${idPrefix}-precon-notes`}
                  type="text"
                  value={draft.preconceptionNotes}
                  onChange={(e) =>
                    onChange({ ...draft, preconceptionNotes: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
            </div>

            {/* Previous Pregnancies Table */}
            <div className="space-y-2.5 border-t border-[#230A49]/10 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--brand-plum)]">
                  {bp.previousPregnanciesHeading}
                </p>
                <button
                  type="button"
                  onClick={addPrevRow}
                  className="inline-flex min-h-8 items-center gap-1 rounded-full bg-[var(--surface-lilac)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{bp.addPreviousPregnancyButton}</span>
                </button>
              </div>
              {draft.previousPregnancies.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  {bp.noPreviousPregnancies}
                </p>
              ) : (
                <div className="space-y-3">
                  {draft.previousPregnancies.map((row, idx) => (
                    <fieldset
                      key={row.key}
                      className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/40 p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <legend className="text-xs font-bold text-[var(--brand-plum)]">
                          #{row.order || idx + 1}
                        </legend>
                        <button
                          type="button"
                          onClick={() =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.filter(
                                  (r) => r.key !== row.key,
                                ),
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--status-error-ink)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{bp.removeRowButton}</span>
                        </button>
                      </div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-4">
                        <input
                          type="number"
                          placeholder={bp.prevYearLabel}
                          aria-label={bp.prevYearLabel}
                          value={row.year}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, year: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="number"
                          placeholder={bp.prevAncVisitsLabel}
                          aria-label={bp.prevAncVisitsLabel}
                          value={row.ancVisits}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, ancVisits: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="text"
                          placeholder={bp.prevPlaceLabel}
                          aria-label={bp.prevPlaceLabel}
                          value={row.placeOfBirth}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, placeOfBirth: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="number"
                          placeholder={bp.prevGestationLabel}
                          aria-label={bp.prevGestationLabel}
                          value={row.gestationWeeks}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, gestationWeeks: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="text"
                          placeholder={bp.prevModeLabel}
                          aria-label={bp.prevModeLabel}
                          value={row.modeOfBirth}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, modeOfBirth: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="number"
                          placeholder={bp.prevWeightLabel}
                          aria-label={bp.prevWeightLabel}
                          value={row.birthWeightGrams}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, birthWeightGrams: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <select
                          aria-label={bp.prevSexLabel}
                          value={row.sex}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, sex: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        >
                          <option value="">{bp.prevSexLabel}</option>
                          <option value="FEMALE">
                            {en.birth.sexOptions.FEMALE}
                          </option>
                          <option value="MALE">
                            {en.birth.sexOptions.MALE}
                          </option>
                          <option value="UNSPECIFIED">
                            {en.birth.sexOptions.UNSPECIFIED}
                          </option>
                        </select>
                        <input
                          type="text"
                          placeholder={bp.prevOutcomeLabel}
                          aria-label={bp.prevOutcomeLabel}
                          value={row.outcome}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, outcome: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs"
                        />
                        <input
                          type="text"
                          placeholder={bp.prevRhesusLabel}
                          aria-label={bp.prevRhesusLabel}
                          value={row.rhesusAntiD}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, rhesusAntiD: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs sm:col-span-2"
                        />
                        <input
                          type="text"
                          placeholder={bp.prevComplicationsLabel}
                          aria-label={bp.prevComplicationsLabel}
                          value={row.complications}
                          onChange={(e) =>
                            onChange({
                              ...draft,
                              previousPregnancies:
                                draft.previousPregnancies.map((r) =>
                                  r.key === row.key
                                    ? { ...r, complications: e.target.value }
                                    : r,
                                ),
                            })
                          }
                          className="mh-input text-xs sm:col-span-2"
                        />
                      </div>
                    </fieldset>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* Subsection C: 1st-Visit Physical Exam & PHQ-2 */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white">
        <button
          type="button"
          onClick={() => setOpenExam((p) => !p)}
          aria-expanded={openExam}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold text-[var(--brand-plum)]"
        >
          <span>{bp.sectionExamTitle}</span>
          {openExam ? (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {openExam ? (
          <div className="space-y-4 border-t border-[#230A49]/10 p-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor={`${idPrefix}-bp-sys`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.bookingBpSystolicLabel}
                </label>
                <input
                  id={`${idPrefix}-bp-sys`}
                  type="number"
                  value={draft.bookingBpSystolic}
                  onChange={(e) =>
                    onChange({ ...draft, bookingBpSystolic: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-bp-dia`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.bookingBpDiastolicLabel}
                </label>
                <input
                  id={`${idPrefix}-bp-dia`}
                  type="number"
                  value={draft.bookingBpDiastolic}
                  onChange={(e) =>
                    onChange({ ...draft, bookingBpDiastolic: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`${idPrefix}-pulse`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.bookingPulseBpmLabel}
                </label>
                <input
                  id={`${idPrefix}-pulse`}
                  type="number"
                  value={draft.bookingPulseBpm}
                  onChange={(e) =>
                    onChange({ ...draft, bookingPulseBpm: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
              {(
                [
                  ["generalExam", bp.generalExamLabel],
                  ["cvsExam", bp.cvsExamLabel],
                  ["respiratoryExam", bp.respiratoryExamLabel],
                  ["breastExam", bp.breastExamLabel],
                  ["abdominalExam", bp.abdominalExamLabel],
                  ["genitalExam", bp.genitalExamLabel],
                ] as const
              ).map(([fieldKey, label]) => (
                <div key={fieldKey}>
                  <label
                    htmlFor={`${idPrefix}-${fieldKey}`}
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {label}
                  </label>
                  <input
                    id={`${idPrefix}-${fieldKey}`}
                    type="text"
                    value={draft[fieldKey]}
                    onChange={(e) =>
                      onChange({ ...draft, [fieldKey]: e.target.value })
                    }
                    className="mh-input mt-1"
                  />
                </div>
              ))}
            </div>

            {/* Interactive PHQ-2 Screener */}
            <div className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/50 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[var(--brand-plum)]">
                  {f.phq2Heading}
                </p>
                {livePhq2 ? (
                  <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-[var(--brand-plum)]">
                    {f.phq2ScoreLabel}: {livePhq2.score} / 6
                  </span>
                ) : null}
              </div>
              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={`${idPrefix}-bp-phq1`}
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {f.phq2Q1}
                  </label>
                  <select
                    id={`${idPrefix}-bp-phq1`}
                    value={draft.phq2Q1}
                    onChange={(e) =>
                      onChange({ ...draft, phq2Q1: e.target.value })
                    }
                    className="mh-input mt-1"
                  >
                    <option value="">{f.unsetOption}</option>
                    {PHQ2_SCORE_VALUES.map((val) => (
                      <option key={val} value={String(val)}>
                        {f.phq2Options[String(val) as "0" | "1" | "2" | "3"]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor={`${idPrefix}-bp-phq2`}
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {f.phq2Q2}
                  </label>
                  <select
                    id={`${idPrefix}-bp-phq2`}
                    value={draft.phq2Q2}
                    onChange={(e) =>
                      onChange({ ...draft, phq2Q2: e.target.value })
                    }
                    className="mh-input mt-1"
                  >
                    <option value="">{f.unsetOption}</option>
                    {PHQ2_SCORE_VALUES.map((val) => (
                      <option key={val} value={String(val)}>
                        {f.phq2Options[String(val) as "0" | "1" | "2" | "3"]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {livePhq2?.requiresPsychologistReferral ? (
                <p className="mt-2.5 rounded-xl border border-[#5B21B6]/25 bg-white px-3 py-2 text-xs font-semibold text-[var(--brand-plum)]">
                  {f.phq2ReferralPrompt}
                </p>
              ) : null}
              <div className="mt-2.5">
                <label
                  htmlFor={`${idPrefix}-phq-action`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {bp.phq2ActionLabel}
                </label>
                <input
                  id={`${idPrefix}-phq-action`}
                  type="text"
                  value={draft.phq2Action}
                  onChange={(e) =>
                    onChange({ ...draft, phq2Action: e.target.value })
                  }
                  className="mh-input mt-1"
                />
              </div>
            </div>
          </div>
        ) : null}
      </div>

      {isCorrection && onCorrectionReasonChange ? (
        <div>
          <label
            htmlFor={`${idPrefix}-corr-reason`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {en.clinicClinical.correctionReasonLabel}
          </label>
          <input
            id={`${idPrefix}-corr-reason`}
            type="text"
            required
            value={correctionReason}
            onChange={(e) => onCorrectionReasonChange(e.target.value)}
            placeholder={en.clinicClinical.correctionReasonPlaceholder}
            className="mh-input mt-1"
          />
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2.5">
        <button
          type="submit"
          disabled={saving}
          className="mh-btn-primary text-xs"
        >
          {saving ? savingLabel : submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="mh-btn-secondary text-xs"
        >
          {en.clinicClinical.cancelButton}
        </button>
      </div>
    </form>
  );
}

interface BookingProfileSummaryCardProps {
  profile: SerializedMaternalBookingProfile;
  mode: "mother" | "clinic";
  onMotherCorrectionRequested?: (msg: string) => void;
  canCorrect?: boolean;
  canVerify?: boolean;
  verifying?: boolean;
  onStartCorrect?: () => void;
  onVerify?: () => void;
}

export function MaternalBookingProfileSummaryCard({
  profile,
  mode,
  onMotherCorrectionRequested,
  canCorrect = false,
  canVerify = false,
  verifying = false,
  onStartCorrect,
  onVerify,
}: BookingProfileSummaryCardProps) {
  const [showHistoryDetails, setShowHistoryDetails] = useState(false);
  const bp = en.clinicClinical.bookingProfile;
  const nr = en.clinicClinical.notRecorded;

  const medicalFlags: Array<{ label: string; value: boolean | null }> = [
    { label: bp.hasDiabetesLabel, value: profile.hasDiabetes },
    { label: bp.hasHypertensionLabel, value: profile.hasHypertension },
    { label: bp.hasBloodTransfusionLabel, value: profile.hasBloodTransfusion },
    { label: bp.hasTbHistoryLabel, value: profile.hasTbHistory },
    {
      label: bp.hasMentalIllnessHistoryLabel,
      value: profile.hasMentalIllnessHistory,
    },
    {
      label: bp.familyMultiplePregnancyLabel,
      value: profile.familyMultiplePregnancy,
    },
    { label: bp.preconceptionCareLabel, value: profile.preconceptionCare },
  ].filter((item) => item.value !== null);

  return (
    <article className="rounded-2xl border border-[#230A49]/10 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold text-[var(--brand-plum)]">
          {bp.bookingDateLabel}: {profile.eventDate}
        </p>
        <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
          {profile.isCurrent
            ? en.pregnancy.detail.currentBadge
            : en.pregnancy.detail.supersededBadge}
        </span>
      </div>

      {/* Registration & Booking Vitals */}
      <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-[var(--text-muted)]">{bp.ancNumberLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.ancNumber ?? nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.pncNumberLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.pncNumber ?? nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.groupAncLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {formatBoolValue(profile.groupAnc)}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.weightKgLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.bookingWeightKg !== null
              ? `${profile.bookingWeightKg} kg`
              : nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.heightCmLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.bookingHeightCm !== null
              ? `${profile.bookingHeightCm} cm`
              : nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.bmiPreviewLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.bookingBmi !== null
              ? `${profile.bookingBmi.toFixed(1)} kg/m²`
              : nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">{bp.bookingBpLabel}</dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.bookingBpSystolic !== null ||
            profile.bookingBpDiastolic !== null
              ? `${profile.bookingBpSystolic ?? "—"} / ${profile.bookingBpDiastolic ?? "—"} mmHg`
              : nr}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--text-muted)]">
            {en.clinicClinical.ancFields.phq2ScoreLabel}
          </dt>
          <dd className="font-semibold text-[var(--text-charcoal)]">
            {profile.phq2Score !== null ? `${profile.phq2Score} / 6` : nr}
          </dd>
        </div>
      </dl>

      {profile.phq2Score !== null && profile.phq2Score >= 3 ? (
        <p className="mt-2.5 rounded-xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] px-3 py-2 text-xs font-semibold text-[var(--brand-plum)]">
          {en.clinicClinical.ancFields.phq2ReferralPrompt}
          {profile.phq2Action ? ` · ${profile.phq2Action}` : ""}
        </p>
      ) : null}

      {/* Collapsible Full Details */}
      <div className="mt-3">
        <button
          type="button"
          onClick={() => setShowHistoryDetails((p) => !p)}
          aria-expanded={showHistoryDetails}
          className="inline-flex min-h-8 items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
        >
          {showHistoryDetails ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {showHistoryDetails
              ? en.pregnancy.detail.hideHistoryButton
              : `${bp.sectionHistoryTitle} & ${bp.sectionExamTitle}`}
          </span>
        </button>

        {showHistoryDetails ? (
          <div className="mt-3 space-y-3 rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/30 p-3 text-xs">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {profile.county ? (
                <div>
                  <dt className="text-[var(--text-muted)]">{bp.countyLabel}</dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.county}
                  </dd>
                </div>
              ) : null}
              {profile.subCounty ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.subCountyLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.subCounty}
                  </dd>
                </div>
              ) : null}
              {profile.ward ? (
                <div>
                  <dt className="text-[var(--text-muted)]">{bp.wardLabel}</dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.ward}
                  </dd>
                </div>
              ) : null}
              {profile.chuName ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.chuNameLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.chuName}
                  </dd>
                </div>
              ) : null}
              {profile.nextOfKinName ? (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">
                    {bp.nextOfKinNameLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.nextOfKinName}
                    {profile.nextOfKinRelationship
                      ? ` (${profile.nextOfKinRelationship})`
                      : ""}
                    {profile.nextOfKinPhone
                      ? ` · ${profile.nextOfKinPhone}`
                      : ""}
                  </dd>
                </div>
              ) : null}
              {medicalFlags.map((flag) => (
                <div key={flag.label}>
                  <dt className="text-[var(--text-muted)]">{flag.label}</dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {formatBoolValue(flag.value)}
                  </dd>
                </div>
              ))}
              {profile.surgicalHistory ? (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">
                    {bp.surgicalHistoryLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.surgicalHistory}
                  </dd>
                </div>
              ) : null}
              {profile.drugAllergies ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.drugAllergiesLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.drugAllergies}
                  </dd>
                </div>
              ) : null}
              {profile.otherAllergies ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.otherAllergiesLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.otherAllergies}
                  </dd>
                </div>
              ) : null}
              {profile.generalExam ? (
                <div className="col-span-2">
                  <dt className="text-[var(--text-muted)]">
                    {bp.generalExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.generalExam}
                  </dd>
                </div>
              ) : null}
              {profile.bookingPulseBpm !== null ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.bookingPulseBpmLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.bookingPulseBpm} bpm
                  </dd>
                </div>
              ) : null}
              {profile.cvsExam ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.cvsExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.cvsExam}
                  </dd>
                </div>
              ) : null}
              {profile.respiratoryExam ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.respiratoryExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.respiratoryExam}
                  </dd>
                </div>
              ) : null}
              {profile.breastExam ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.breastExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.breastExam}
                  </dd>
                </div>
              ) : null}
              {profile.abdominalExam ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.abdominalExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.abdominalExam}
                  </dd>
                </div>
              ) : null}
              {profile.genitalExam ? (
                <div>
                  <dt className="text-[var(--text-muted)]">
                    {bp.genitalExamLabel}
                  </dt>
                  <dd className="font-semibold text-[var(--text-charcoal)]">
                    {profile.genitalExam}
                  </dd>
                </div>
              ) : null}
            </dl>

            {profile.previousPregnancies.length > 0 ? (
              <div className="overflow-x-auto rounded-lg border border-[#230A49]/10 bg-white">
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-[#230A49]/10 bg-[var(--surface-lilac)] text-[var(--brand-plum)]">
                      <th className="px-2 py-1.5 font-bold">#</th>
                      <th className="px-2 py-1.5 font-bold">
                        {bp.prevYearLabel}
                      </th>
                      <th className="px-2 py-1.5 font-bold">
                        {bp.prevPlaceLabel}
                      </th>
                      <th className="px-2 py-1.5 font-bold">
                        {bp.prevModeLabel}
                      </th>
                      <th className="px-2 py-1.5 font-bold">
                        {bp.prevWeightLabel}
                      </th>
                      <th className="px-2 py-1.5 font-bold">
                        {bp.prevOutcomeLabel}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#230A49]/10">
                    {profile.previousPregnancies.map((row) => (
                      <tr key={row.order}>
                        <td className="px-2 py-1.5 font-semibold">
                          {row.order}
                        </td>
                        <td className="px-2 py-1.5">{row.year ?? "—"}</td>
                        <td className="px-2 py-1.5">
                          {row.placeOfBirth ?? "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          {row.modeOfBirth ?? "—"}
                        </td>
                        <td className="px-2 py-1.5">
                          {row.birthWeightGrams ?? "—"}
                        </td>
                        <td className="px-2 py-1.5">{row.outcome ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-3">
        <ProvenancePills
          origin={profile.origin}
          authorName={profile.authorName}
          clinicName={profile.clinicName}
          verificationStatus={profile.verificationStatus}
        />
      </div>

      {profile.correctionReason ? (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          <strong className="text-[var(--brand-plum)]">
            {en.pregnancy.detail.reasonPrefix}
          </strong>{" "}
          {profile.correctionReason}
        </p>
      ) : null}

      {mode === "mother" && onMotherCorrectionRequested && profile.isCurrent ? (
        <ClinicCorrectionRequestControl
          entryId={profile.entryId}
          onSubmitted={onMotherCorrectionRequested}
        />
      ) : null}

      {mode === "clinic" && (canCorrect || canVerify) ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {canCorrect && onStartCorrect ? (
            <button
              type="button"
              onClick={onStartCorrect}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.correctButton}</span>
            </button>
          ) : null}
          {canVerify && onVerify ? (
            <button
              type="button"
              disabled={verifying}
              onClick={onVerify}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {verifying
                  ? en.clinicClinical.verifyingButton
                  : en.clinicClinical.verifyButton}
              </span>
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
