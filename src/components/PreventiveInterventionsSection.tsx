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
import {
  ANC_CONTACT_NUMBERS,
  IFAS_SCHEDULE_GUIDE,
  PREVENTIVE_INTERVENTION_CATEGORIES,
  PREVENTIVE_INTERVENTION_CATEGORY_LABELS,
  type PreventiveInterventionCategory,
  type SerializedPreventiveIntervention,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";

interface PreventiveDraft {
  category: PreventiveInterventionCategory;
  itemName: string;
  doseNumber: string;
  contactNumber: string;
  gestationWeeks: string;
  quantityDispensed: string;
  dosageInstructions: string;
  dateGiven: string;
  nextDueDate: string;
  continued: string;
  adherenceNotes: string;
}

function createEmptyDraft(): PreventiveDraft {
  return {
    category: "IFAS",
    itemName: "IFAS (60mg Iron + 400mcg Folic Acid)",
    doseNumber: "",
    contactNumber: "",
    gestationWeeks: "",
    quantityDispensed: "",
    dosageInstructions: "",
    dateGiven: "",
    nextDueDate: "",
    continued: "",
    adherenceNotes: "",
  };
}

function draftFromItem(
  item: SerializedPreventiveIntervention,
): PreventiveDraft {
  return {
    category: item.category,
    itemName: item.itemName,
    doseNumber: item.doseNumber !== null ? String(item.doseNumber) : "",
    contactNumber: item.contactNumber !== null ? String(item.contactNumber) : "",
    gestationWeeks:
      item.gestationWeeks !== null ? String(item.gestationWeeks) : "",
    quantityDispensed:
      item.quantityDispensed !== null ? String(item.quantityDispensed) : "",
    dosageInstructions: item.dosageInstructions ?? "",
    dateGiven: item.dateGiven,
    nextDueDate: item.nextDueDate ?? "",
    continued:
      item.continued === true
        ? "true"
        : item.continued === false
          ? "false"
          : "",
    adherenceNotes: item.adherenceNotes ?? "",
  };
}

function strToInt(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? Math.trunc(n) : null;
}

function strToBool(v: string): boolean | null {
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

function serializeDraft(draft: PreventiveDraft) {
  return {
    category: draft.category,
    itemName: draft.itemName.trim(),
    doseNumber: strToInt(draft.doseNumber),
    contactNumber: strToInt(draft.contactNumber),
    gestationWeeks: strToInt(draft.gestationWeeks),
    quantityDispensed: strToInt(draft.quantityDispensed),
    dosageInstructions:
      draft.dosageInstructions.trim().length > 0
        ? draft.dosageInstructions.trim()
        : null,
    dateGiven: draft.dateGiven.trim(),
    nextDueDate:
      draft.nextDueDate.trim().length > 0 ? draft.nextDueDate.trim() : null,
    continued: strToBool(draft.continued),
    adherenceNotes:
      draft.adherenceNotes.trim().length > 0
        ? draft.adherenceNotes.trim()
        : null,
  };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface PreventiveInterventionsSectionProps {
  mode: "clinic" | "mother";
  pregnancyId: string;
  items: ReadonlyArray<SerializedPreventiveIntervention>;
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

export function PreventiveInterventionsSection({
  mode,
  pregnancyId,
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
}: PreventiveInterventionsSectionProps) {
  const copy = en.clinicClinical.preventive;
  const nr = en.clinicClinical.notRecorded;
  const f = en.clinicClinical.ancFields;

  const currentItems = items.filter((item) => item.isCurrent);
  const historyItems = items.filter((item) => !item.isCurrent);

  const [showAdd, setShowAdd] = useState(false);
  const [addDraft, setAddDraft] = useState<PreventiveDraft>(createEmptyDraft);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrDraft, setCorrDraft] = useState<PreventiveDraft>(createEmptyDraft);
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

  function canCorrect(item: SerializedPreventiveIntervention): boolean {
    if (
      mode !== "clinic" ||
      !canWrite ||
      !item.isCurrent ||
      allPredecessors?.has(item.entryId)
    ) {
      return false;
    }
    return item.origin === "CLINIC_RECORDED" && item.creatingClinicId === clinicId;
  }

  function canVerify(item: SerializedPreventiveIntervention): boolean {
    return (
      mode === "clinic" &&
      canWrite &&
      isDesignatedVerifier &&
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
          recordType: "PREVENTIVE_INTERVENTION",
          pregnancyId,
          ...serializeDraft(addDraft),
        }),
      });
      if (response.ok) {
        setShowAdd(false);
        setAddDraft(createEmptyDraft());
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
      const response = await fetch(`/api/clinic/entries/${correctingId}/correct`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          correctionReason: corrReason.trim(),
          correctionRequestId: linkedRequestId,
          payload: serializeDraft(corrDraft),
        }),
      });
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

  function renderFormFields(
    idPrefix: string,
    draft: PreventiveDraft,
    setDraft: (next: PreventiveDraft) => void,
  ) {
    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-cat`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.categoryLabel}
            </label>
            <select
              id={`${idPrefix}-cat`}
              value={draft.category}
              onChange={(e) => {
                const nextCat = e.target
                  .value as PreventiveInterventionCategory;
                const defaultName =
                  nextCat === "IFAS"
                    ? "IFAS (60mg Iron + 400mcg Folic Acid)"
                    : nextCat === "LLIN"
                      ? "LLIN Issued"
                      : nextCat === "DEWORMING"
                        ? "Mebendazole 500mg"
                        : draft.itemName;
                setDraft({ ...draft, category: nextCat, itemName: defaultName });
              }}
              className="mh-input mt-1"
            >
              {PREVENTIVE_INTERVENTION_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {PREVENTIVE_INTERVENTION_CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-item`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.itemNameLabel}
            </label>
            <input
              id={`${idPrefix}-item`}
              type="text"
              required
              value={draft.itemName}
              placeholder={copy.itemNamePlaceholder}
              onChange={(e) => setDraft({ ...draft, itemName: e.target.value })}
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-date`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.dateGivenLabel}
            </label>
            <input
              id={`${idPrefix}-date`}
              type="date"
              required
              value={draft.dateGiven}
              onChange={(e) =>
                setDraft({ ...draft, dateGiven: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-next`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.nextDueDateLabel}
            </label>
            <input
              id={`${idPrefix}-next`}
              type="date"
              value={draft.nextDueDate}
              onChange={(e) =>
                setDraft({ ...draft, nextDueDate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-dose`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.doseNumberLabel}
            </label>
            <input
              id={`${idPrefix}-dose`}
              type="number"
              min={1}
              max={12}
              value={draft.doseNumber}
              onChange={(e) =>
                setDraft({ ...draft, doseNumber: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-contact`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.contactNumberLabel}
            </label>
            <select
              id={`${idPrefix}-contact`}
              value={draft.contactNumber}
              onChange={(e) =>
                setDraft({ ...draft, contactNumber: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              {ANC_CONTACT_NUMBERS.map((n) => (
                <option key={n} value={String(n)}>
                  {en.pregnancy.detail.contactPrefix} {n}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-gest`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.gestationWeeksLabel}
            </label>
            <input
              id={`${idPrefix}-gest`}
              type="number"
              min={0}
              max={45}
              value={draft.gestationWeeks}
              onChange={(e) =>
                setDraft({ ...draft, gestationWeeks: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-qty`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.quantityDispensedLabel}
            </label>
            <input
              id={`${idPrefix}-qty`}
              type="number"
              min={0}
              max={500}
              value={draft.quantityDispensed}
              onChange={(e) =>
                setDraft({ ...draft, quantityDispensed: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cont`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.continuedLabel}
            </label>
            <select
              id={`${idPrefix}-cont`}
              value={draft.continued}
              onChange={(e) =>
                setDraft({ ...draft, continued: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              <option value="true">{f.yesOption}</option>
              <option value="false">{f.noOption}</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-instr`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.dosageInstructionsLabel}
            </label>
            <input
              id={`${idPrefix}-instr`}
              type="text"
              value={draft.dosageInstructions}
              onChange={(e) =>
                setDraft({ ...draft, dosageInstructions: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div className="sm:col-span-3">
            <label
              htmlFor={`${idPrefix}-adh`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.adherenceNotesLabel}
            </label>
            <input
              id={`${idPrefix}-adh`}
              type="text"
              value={draft.adherenceNotes}
              onChange={(e) =>
                setDraft({ ...draft, adherenceNotes: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
        </div>

        {draft.category === "IFAS" ? (
          <div className="rounded-xl border border-[#230A49]/10 bg-white p-3 text-xs">
            <p className="font-bold text-[var(--brand-plum)]">
              {copy.ifasGuideHeading}
            </p>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {IFAS_SCHEDULE_GUIDE.map((row) => (
                <div
                  key={row.contactLabel}
                  className="rounded-lg bg-[var(--surface-lilac)]/50 px-2.5 py-1.5"
                >
                  <span className="font-semibold text-[var(--brand-plum)]">
                    {row.contactLabel} ({row.gestationRange}):
                  </span>{" "}
                  <span className="font-bold text-[var(--text-charcoal)]">
                    {row.tabletsGuide} {copy.ifasTabletsSuffix}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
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
              setAddDraft(createEmptyDraft());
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
          {renderFormFields("prev-add", addDraft, setAddDraft)}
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
                      {item.itemName}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {PREVENTIVE_INTERVENTION_CATEGORY_LABELS[item.category]}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.currentBadge}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                    {item.dateGiven}
                  </span>
                </div>

                <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.doseNumberLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.doseNumber !== null ? `#${item.doseNumber}` : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.quantityDispensedLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.quantityDispensed !== null
                        ? String(item.quantityDispensed)
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.gestationWeeksLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.gestationWeeks !== null
                        ? `${item.gestationWeeks} ${en.clinicClinical.maternalWeightPlot.weekShort}`
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.nextDueDateLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.nextDueDate ?? nr}
                    </dd>
                  </div>
                  {item.contactNumber !== null ? (
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {copy.contactNumberLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {en.pregnancy.detail.contactPrefix} {item.contactNumber}
                      </dd>
                    </div>
                  ) : null}
                  {item.continued !== null ? (
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {copy.continuedLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.continued ? f.yesOption : f.noOption}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                {item.dosageInstructions ? (
                  <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                    <strong className="text-[var(--brand-plum)]">
                      {copy.dosageInstructionsLabel}:
                    </strong>{" "}
                    {item.dosageInstructions}
                  </p>
                ) : null}

                {item.adherenceNotes ? (
                  <p className="mt-1 text-xs text-[var(--text-charcoal)]">
                    <strong className="text-[var(--brand-plum)]">
                      {copy.adherenceNotesLabel}:
                    </strong>{" "}
                    {item.adherenceNotes}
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
                        <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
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
                    <p className="text-xs font-bold text-[var(--brand-plum)]">
                      {en.clinicClinical.correctingHeading}
                    </p>
                    {renderFormFields(
                      `prev-corr-${item.entryId}`,
                      corrDraft,
                      setCorrDraft,
                    )}
                    <div>
                      <label
                        htmlFor={`prev-corr-reason-${item.entryId}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`prev-corr-reason-${item.entryId}`}
                        type="text"
                        required
                        value={corrReason}
                        onChange={(e) => setCorrReason(e.target.value)}
                        placeholder={
                          en.clinicClinical.correctionReasonPlaceholder
                        }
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
                          ? en.clinicClinical.savingCorrectionButton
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
        <div className="mt-4 border-t border-[#230A49]/10 pt-3">
          <button
            type="button"
            onClick={() => setShowHistory((p) => !p)}
            aria-expanded={showHistory}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
          >
            {showHistory ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {en.clinicClinical.previousVersions} ({historyItems.length})
            </span>
          </button>
          {showHistory ? (
            <div className="mt-3 space-y-2.5">
              {historyItems.map((item) => (
                <div
                  key={item.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/60 p-3.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--brand-plum)]">
                      {item.itemName} · {item.dateGiven}
                    </span>
                    <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.supersededBadge}
                    </span>
                  </div>
                  <div className="mt-2">
                    <ProvenancePills
                      origin={item.origin}
                      authorName={item.authorName}
                      clinicName={item.clinicName}
                      verificationStatus={item.verificationStatus}
                    />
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
