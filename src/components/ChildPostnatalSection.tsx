"use client";

import {
  ChevronDown,
  ChevronUp,
  PencilLine,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ClinicCorrectionRequestControl,
  ProvenancePills,
} from "@/components/ClinicalProvenanceControls";
import { en } from "@/lib/i18n";
import {
  CHILD_GENERAL_CONDITION_LABELS,
  CHILD_GENERAL_CONDITIONS,
  type ChildGeneralCondition,
  POSTNATAL_VISIT_TIMING_LABELS,
  POSTNATAL_VISIT_TIMINGS,
  type PostnatalVisitTiming,
  PRETERM_SUPPLEMENT_CODES,
  PRETERM_SUPPLEMENT_LABELS,
  type PretermSupplementCode,
  type SerializedChildPostnatalVisit,
  SICKLE_CELL_RESULT_LABELS,
  SICKLE_CELL_RESULTS,
  type SickleCellResult,
  UMBILICAL_CORD_STATUS_LABELS,
  UMBILICAL_CORD_STATUSES,
  type UmbilicalCordStatus,
} from "@/lib/phase3-handbook";

type TriState = "" | "true" | "false";

function boolToTri(val: boolean | null): TriState {
  if (val === true) return "true";
  if (val === false) return "false";
  return "";
}

function triToBool(val: TriState): boolean | null {
  if (val === "true") return true;
  if (val === "false") return false;
  return null;
}

function parseOptionalInt(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isInteger(parsed) ? parsed : null;
}

function parseOptionalFloat(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const parsed = Number.parseFloat(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function formatYesNo(val: boolean | null, nr: string): string {
  if (val === true) return en.clinicClinical.yesOption;
  if (val === false) return en.clinicClinical.noOption;
  return nr;
}

function toggleCode<T extends string>(list: T[], code: T): T[] {
  return list.includes(code)
    ? list.filter((item) => item !== code)
    : [...list, code];
}

interface ChildPncDraft {
  visitTiming: PostnatalVisitTiming;
  visitDate: string;
  nextVisitDate: string;
  generalCondition: ChildGeneralCondition | "";
  temperatureC: string;
  respiratoryRate: string;
  oxygenSaturationPct: string;
  wetDiapersPerDay: string;
  pallorPresent: TriState;
  jaundicePresent: TriState;
  dehydrationPresent: TriState;
  exclusiveBreastfeeding: TriState;
  bfPositioningCorrect: TriState;
  bfAttachmentGood: TriState;
  unableToBreastfeed: TriState;
  otherFeedsBefore6Mo: TriState;
  umbilicalCordStatus: UmbilicalCordStatus | "";
  sleepProblems: TriState;
  irritable: TriState;
  lethargy: TriState;
  immunizationStarted: TriState;
  pretermSupplements: PretermSupplementCode[];
  sickleCellScreening: SickleCellResult | "";
  clinicalNotes: string;
}

function createEmptyChildPncDraft(): ChildPncDraft {
  return {
    visitTiming: "WITHIN_48_HOURS",
    visitDate: "",
    nextVisitDate: "",
    generalCondition: "",
    temperatureC: "",
    respiratoryRate: "",
    oxygenSaturationPct: "",
    wetDiapersPerDay: "",
    pallorPresent: "",
    jaundicePresent: "",
    dehydrationPresent: "",
    exclusiveBreastfeeding: "",
    bfPositioningCorrect: "",
    bfAttachmentGood: "",
    unableToBreastfeed: "",
    otherFeedsBefore6Mo: "",
    umbilicalCordStatus: "",
    sleepProblems: "",
    irritable: "",
    lethargy: "",
    immunizationStarted: "",
    pretermSupplements: [],
    sickleCellScreening: "",
    clinicalNotes: "",
  };
}

function draftFromItem(item: SerializedChildPostnatalVisit): ChildPncDraft {
  return {
    visitTiming: item.visitTiming,
    visitDate: item.visitDate,
    nextVisitDate: item.nextVisitDate ?? "",
    generalCondition: item.generalCondition ?? "",
    temperatureC: item.temperatureC !== null ? String(item.temperatureC) : "",
    respiratoryRate:
      item.respiratoryRate !== null ? String(item.respiratoryRate) : "",
    oxygenSaturationPct:
      item.oxygenSaturationPct !== null ? String(item.oxygenSaturationPct) : "",
    wetDiapersPerDay:
      item.wetDiapersPerDay !== null ? String(item.wetDiapersPerDay) : "",
    pallorPresent: boolToTri(item.pallorPresent),
    jaundicePresent: boolToTri(item.jaundicePresent),
    dehydrationPresent: boolToTri(item.dehydrationPresent),
    exclusiveBreastfeeding: boolToTri(item.exclusiveBreastfeeding),
    bfPositioningCorrect: boolToTri(item.bfPositioningCorrect),
    bfAttachmentGood: boolToTri(item.bfAttachmentGood),
    unableToBreastfeed: boolToTri(item.unableToBreastfeed),
    otherFeedsBefore6Mo: boolToTri(item.otherFeedsBefore6Mo),
    umbilicalCordStatus: item.umbilicalCordStatus ?? "",
    sleepProblems: boolToTri(item.sleepProblems),
    irritable: boolToTri(item.irritable),
    lethargy: boolToTri(item.lethargy),
    immunizationStarted: boolToTri(item.immunizationStarted),
    pretermSupplements: item.pretermSupplements
      ? [...item.pretermSupplements]
      : [],
    sickleCellScreening: item.sickleCellScreening ?? "",
    clinicalNotes: item.clinicalNotes ?? "",
  };
}

function serializeDraft(draft: ChildPncDraft) {
  return {
    visitTiming: draft.visitTiming,
    visitDate: draft.visitDate.trim(),
    nextVisitDate: draft.nextVisitDate.trim() || null,
    generalCondition: draft.generalCondition || null,
    temperatureC: parseOptionalFloat(draft.temperatureC),
    respiratoryRate: parseOptionalInt(draft.respiratoryRate),
    oxygenSaturationPct: parseOptionalInt(draft.oxygenSaturationPct),
    wetDiapersPerDay: parseOptionalInt(draft.wetDiapersPerDay),
    pallorPresent: triToBool(draft.pallorPresent),
    jaundicePresent: triToBool(draft.jaundicePresent),
    dehydrationPresent: triToBool(draft.dehydrationPresent),
    exclusiveBreastfeeding: triToBool(draft.exclusiveBreastfeeding),
    bfPositioningCorrect: triToBool(draft.bfPositioningCorrect),
    bfAttachmentGood: triToBool(draft.bfAttachmentGood),
    unableToBreastfeed: triToBool(draft.unableToBreastfeed),
    otherFeedsBefore6Mo: triToBool(draft.otherFeedsBefore6Mo),
    umbilicalCordStatus: draft.umbilicalCordStatus || null,
    sleepProblems: triToBool(draft.sleepProblems),
    irritable: triToBool(draft.irritable),
    lethargy: triToBool(draft.lethargy),
    immunizationStarted: triToBool(draft.immunizationStarted),
    pretermSupplements:
      draft.pretermSupplements.length > 0 ? draft.pretermSupplements : null,
    sickleCellScreening: draft.sickleCellScreening || null,
    clinicalNotes: draft.clinicalNotes.trim() || null,
  };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface ChildPostnatalSectionProps {
  mode: "clinic" | "mother";
  childId: string;
  items: ReadonlyArray<SerializedChildPostnatalVisit>;
  isActive?: boolean;
  canWrite?: boolean;
  clinicId?: string;
  isDesignatedVerifier?: boolean;
  allPredecessors?: ReadonlySet<string>;
  verifyingEntryId?: string | null;
  activeCorrectEntryId?: string | null;
  activeRequestId?: string | null;
  onClearActiveCorrection?: () => void;
  onVerify?: (entryId: string) => void;
  onMutated?: () => Promise<void>;
  onNotice?: (message: string) => void;
  onError?: (message: string | null) => void;
}

export function ChildPostnatalSection({
  mode,
  childId,
  items,
  isActive = false,
  canWrite = false,
  clinicId = "",
  isDesignatedVerifier = false,
  allPredecessors,
  verifyingEntryId = null,
  activeCorrectEntryId = null,
  activeRequestId = null,
  onClearActiveCorrection,
  onVerify,
  onMutated,
  onNotice,
  onError,
}: ChildPostnatalSectionProps) {
  const copy = en.clinicClinical.childPnc;
  const nr = en.clinicClinical.notRecorded;

  const currentItems = items.filter((item) => item.isCurrent);
  const historyItems = items.filter((item) => !item.isCurrent);

  const [showAdd, setShowAdd] = useState(false);
  const [addDraft, setAddDraft] = useState<ChildPncDraft>(
    createEmptyChildPncDraft,
  );
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrDraft, setCorrDraft] = useState<ChildPncDraft>(
    createEmptyChildPncDraft,
  );
  const [corrReason, setCorrReason] = useState("");
  const [corrSaving, setCorrSaving] = useState(false);

  if (
    mode === "clinic" &&
    canWrite &&
    activeCorrectEntryId &&
    activeCorrectEntryId !== syncedActiveEntryId
  ) {
    const match = items.find((i) => i.entryId === activeCorrectEntryId);
    if (match) {
      setSyncedActiveEntryId(activeCorrectEntryId);
      setCorrectingId(match.entryId);
      setLinkedRequestId(activeRequestId ?? null);
      setCorrDraft(draftFromItem(match));
      setCorrReason("");
    }
  }

  function canCorrect(item: SerializedChildPostnatalVisit): boolean {
    if (
      mode !== "clinic" ||
      !canWrite ||
      !item.isCurrent ||
      allPredecessors?.has(item.entryId)
    ) {
      return false;
    }
    return (
      item.origin === "CLINIC_RECORDED" && item.creatingClinicId === clinicId
    );
  }

  function canVerify(item: SerializedChildPostnatalVisit): boolean {
    return (
      mode === "clinic" &&
      canWrite &&
      isDesignatedVerifier &&
      item.isCurrent &&
      !allPredecessors?.has(item.entryId) &&
      item.origin === "CLINIC_RECORDED" &&
      item.creatingClinicId === clinicId &&
      item.verificationStatus === "UNVERIFIED"
    );
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    onError?.(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "CHILD_POSTNATAL_VISIT",
          childId,
          ...serializeDraft(addDraft),
        }),
      });
      if (response.ok) {
        setShowAdd(false);
        setAddDraft(createEmptyChildPncDraft());
        onNotice?.(en.clinicClinical.entrySavedNotice);
        await onMutated?.();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      onError?.(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      onError?.(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  async function handleCorrect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingId || corrSaving) return;
    setCorrSaving(true);
    onError?.(null);

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrReason.trim(),
            correctionRequestId: linkedRequestId,
            payload: serializeDraft(corrDraft),
          }),
        },
      );
      if (response.ok) {
        setCorrectingId(null);
        setSyncedActiveEntryId(null);
        setLinkedRequestId(null);
        setCorrReason("");
        onClearActiveCorrection?.();
        onNotice?.(en.clinicClinical.correctionSavedNotice);
        await onMutated?.();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      onError?.(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      onError?.(en.common.networkError);
    } finally {
      setCorrSaving(false);
    }
  }

  function renderFields(
    idPrefix: string,
    draft: ChildPncDraft,
    setDraft: (next: ChildPncDraft) => void,
  ) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-timing`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.visitTimingLabel}
            </label>
            <select
              id={`${idPrefix}-timing`}
              value={draft.visitTiming}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  visitTiming: e.target.value as PostnatalVisitTiming,
                })
              }
              className="mh-input mt-1"
            >
              {POSTNATAL_VISIT_TIMINGS.map((t) => (
                <option key={t} value={t}>
                  {POSTNATAL_VISIT_TIMING_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-date`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.visitDateLabel}
            </label>
            <input
              id={`${idPrefix}-date`}
              type="date"
              required
              value={draft.visitDate}
              onChange={(e) =>
                setDraft({ ...draft, visitDate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-nextDate`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.nextVisitDateLabel}
            </label>
            <input
              id={`${idPrefix}-nextDate`}
              type="date"
              value={draft.nextVisitDate}
              onChange={(e) =>
                setDraft({ ...draft, nextVisitDate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cond`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.generalConditionLabel}
            </label>
            <select
              id={`${idPrefix}-cond`}
              value={draft.generalCondition}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  generalCondition: e.target.value as
                    | ChildGeneralCondition
                    | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {CHILD_GENERAL_CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {CHILD_GENERAL_CONDITION_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-temp`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.temperatureCLabel}
            </label>
            <input
              id={`${idPrefix}-temp`}
              type="number"
              step="0.1"
              min={32}
              max={43}
              value={draft.temperatureC}
              onChange={(e) =>
                setDraft({ ...draft, temperatureC: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-rr`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.respiratoryRateLabel}
            </label>
            <input
              id={`${idPrefix}-rr`}
              type="number"
              min={10}
              max={140}
              value={draft.respiratoryRate}
              onChange={(e) =>
                setDraft({ ...draft, respiratoryRate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-spo2`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.oxygenSatLabel}
            </label>
            <input
              id={`${idPrefix}-spo2`}
              type="number"
              min={50}
              max={100}
              value={draft.oxygenSaturationPct}
              onChange={(e) =>
                setDraft({ ...draft, oxygenSaturationPct: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-diapers`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.wetDiapersLabel}
            </label>
            <input
              id={`${idPrefix}-diapers`}
              type="number"
              min={0}
              max={30}
              value={draft.wetDiapersPerDay}
              onChange={(e) =>
                setDraft({ ...draft, wetDiapersPerDay: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cord`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.umbilicalCordLabel}
            </label>
            <select
              id={`${idPrefix}-cord`}
              value={draft.umbilicalCordStatus}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  umbilicalCordStatus: e.target.value as
                    | UmbilicalCordStatus
                    | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {UMBILICAL_CORD_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {UMBILICAL_CORD_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-exclBf`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.exclusiveBfLabel}
            </label>
            <select
              id={`${idPrefix}-exclBf`}
              value={draft.exclusiveBreastfeeding}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  exclusiveBreastfeeding: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-bfPos`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.bfPositioningLabel}
            </label>
            <select
              id={`${idPrefix}-bfPos`}
              value={draft.bfPositioningCorrect}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  bfPositioningCorrect: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-bfAtt`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.bfAttachmentLabel}
            </label>
            <select
              id={`${idPrefix}-bfAtt`}
              value={draft.bfAttachmentGood}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  bfAttachmentGood: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-jaundice`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.jaundiceLabel}
            </label>
            <select
              id={`${idPrefix}-jaundice`}
              value={draft.jaundicePresent}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  jaundicePresent: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-imm`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.immunizationStartedLabel}
            </label>
            <select
              id={`${idPrefix}-imm`}
              value={draft.immunizationStarted}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  immunizationStarted: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-scd`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.sickleCellLabel}
            </label>
            <select
              id={`${idPrefix}-scd`}
              value={draft.sickleCellScreening}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  sickleCellScreening: e.target.value as SickleCellResult | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {SICKLE_CELL_RESULTS.map((s) => (
                <option key={s} value={s}>
                  {SICKLE_CELL_RESULT_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-[var(--brand-plum)]">
            {copy.pretermSupplementsLabel}
          </legend>
          <div className="flex flex-wrap gap-2">
            {PRETERM_SUPPLEMENT_CODES.map((code) => {
              const checked = draft.pretermSupplements.includes(code);
              return (
                <label
                  key={code}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#230A49]/15 bg-white px-3 py-1 text-xs"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setDraft({
                        ...draft,
                        pretermSupplements: toggleCode(
                          draft.pretermSupplements,
                          code,
                        ),
                      })
                    }
                  />
                  <span>{PRETERM_SUPPLEMENT_LABELS[code]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.clinicalNotesLabel}
          </label>
          <textarea
            id={`${idPrefix}-notes`}
            rows={2}
            value={draft.clinicalNotes}
            onChange={(e) =>
              setDraft({ ...draft, clinicalNotes: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
      </div>
    );
  }

  return (
    <section className="mh-card p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {copy.heading}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            {copy.subtitle}
          </p>
        </div>
        {mode === "clinic" && canWrite && isActive && !showAdd ? (
          <button
            type="button"
            onClick={() => {
              onError?.(null);
              setAddDraft(createEmptyChildPncDraft());
              setShowAdd(true);
            }}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.addButton}</span>
          </button>
        ) : null}
      </div>

      {mode === "clinic" && canWrite && isActive && showAdd ? (
        <form
          onSubmit={handleAdd}
          noValidate
          className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
        >
          {renderFields("cpnc-add", addDraft, setAddDraft)}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary text-xs"
            >
              {saving ? copy.savingButton : copy.saveButton}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="mh-btn-secondary text-xs"
            >
              {en.clinicClinical.cancelButton}
            </button>
          </div>
        </form>
      ) : null}

      {currentItems.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          {mode === "clinic" ? copy.emptyClinic : copy.emptyMother}
        </p>
      ) : (
        <div className="mt-4 space-y-3.5">
          {currentItems.map((item) => {
            const isCorrecting = correctingId === item.entryId;
            return (
              <article
                key={item.entryId}
                className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {POSTNATAL_VISIT_TIMING_LABELS[item.visitTiming]}
                    </h3>
                    {item.generalCondition ? (
                      <span className="rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {CHILD_GENERAL_CONDITION_LABELS[item.generalCondition]}
                      </span>
                    ) : null}
                    <span className="rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.currentBadge}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                    {item.visitDate}
                  </span>
                </div>

                <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.temperatureCLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.temperatureC !== null
                        ? `${item.temperatureC} °C`
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.umbilicalCordLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.umbilicalCordStatus
                        ? UMBILICAL_CORD_STATUS_LABELS[item.umbilicalCordStatus]
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.exclusiveBfLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatYesNo(item.exclusiveBreastfeeding, nr)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.sickleCellLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.sickleCellScreening
                        ? SICKLE_CELL_RESULT_LABELS[item.sickleCellScreening]
                        : nr}
                    </dd>
                  </div>
                </dl>

                {item.pretermSupplements &&
                item.pretermSupplements.length > 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                    <strong className="text-[var(--brand-plum)]">
                      {copy.pretermSupplementsLabel}:
                    </strong>{" "}
                    {item.pretermSupplements
                      .map((c) => PRETERM_SUPPLEMENT_LABELS[c])
                      .join(", ")}
                  </p>
                ) : null}

                {item.clinicalNotes ? (
                  <p className="mt-1.5 text-xs text-[var(--text-charcoal)]">
                    <strong className="text-[var(--brand-plum)]">
                      {copy.clinicalNotesLabel}:
                    </strong>{" "}
                    {item.clinicalNotes}
                  </p>
                ) : null}

                <div className="mt-3">
                  <ProvenancePills
                    origin={item.origin}
                    authorName={item.authorName}
                    clinicName={item.clinicName}
                    verificationStatus={item.verificationStatus}
                  />
                </div>

                {item.correctionReason ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    <strong className="text-[var(--brand-plum)]">
                      {en.pregnancy.detail.reasonPrefix}
                    </strong>{" "}
                    {item.correctionReason}
                  </p>
                ) : null}

                {mode === "mother" ? (
                  <ClinicCorrectionRequestControl
                    entryId={item.entryId}
                    onSubmitted={(msg) => onNotice?.(msg)}
                  />
                ) : null}

                {mode === "clinic" && canWrite && !isCorrecting ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canCorrect(item) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCorrectingId(item.entryId);
                          setLinkedRequestId(null);
                          setCorrDraft(draftFromItem(item));
                          setCorrReason("");
                          onError?.(null);
                        }}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                      >
                        <PencilLine
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{en.clinicClinical.correctButton}</span>
                      </button>
                    ) : null}
                    {canVerify(item) && onVerify ? (
                      <button
                        type="button"
                        disabled={verifyingEntryId === item.entryId}
                        onClick={() => onVerify(item.entryId)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                      >
                        <ShieldCheck
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>
                          {verifyingEntryId === item.entryId
                            ? en.clinicClinical.verifyingButton
                            : en.clinicClinical.verifyButton}
                        </span>
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {mode === "clinic" && canWrite && isCorrecting ? (
                  <form
                    onSubmit={handleCorrect}
                    noValidate
                    className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                  >
                    {renderFields(
                      `cpnc-corr-${item.entryId}`,
                      corrDraft,
                      setCorrDraft,
                    )}
                    <div>
                      <label
                        htmlFor={`cpnc-reason-${item.entryId}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`cpnc-reason-${item.entryId}`}
                        type="text"
                        required
                        value={corrReason}
                        onChange={(e) => setCorrReason(e.target.value)}
                        className="mh-input mt-1"
                      />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={corrSaving}
                        className="mh-btn-primary text-xs"
                      >
                        {corrSaving
                          ? copy.savingButton
                          : en.clinicClinical.saveCorrectionButton}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCorrectingId(null);
                          setSyncedActiveEntryId(null);
                          setLinkedRequestId(null);
                          onClearActiveCorrection?.();
                        }}
                        className="mh-btn-secondary text-xs"
                      >
                        {en.clinicClinical.cancelButton}
                      </button>
                    </div>
                  </form>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {historyItems.length > 0 ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:underline"
          >
            {showHistory ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>
              {showHistory
                ? en.pregnancy.detail.hideHistory
                : `${en.pregnancy.detail.showHistory} (${historyItems.length})`}
            </span>
          </button>
          {showHistory ? (
            <div className="mt-2 space-y-2">
              {historyItems.map((item) => (
                <div
                  key={item.entryId}
                  className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-cream)] p-3 text-xs opacity-80"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--brand-plum)]">
                      {POSTNATAL_VISIT_TIMING_LABELS[item.visitTiming]} —{" "}
                      {item.visitDate}
                    </span>
                    <span className="rounded-full bg-[var(--surface-lavender)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.supersededBadge}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
