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
  ANTENATAL_INVESTIGATION_LABELS,
  ANTENATAL_INVESTIGATION_TYPES,
  type AntenatalInvestigationType,
  INVESTIGATION_RESULT_STATUS_LABELS,
  INVESTIGATION_RESULT_STATUSES,
  type InvestigationResultStatus,
  type SerializedAntenatalInvestigation,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";

interface InvestigationDraft {
  investigationType: AntenatalInvestigationType;
  datePerformed: string;
  resultValue: string;
  resultUnit: string;
  resultStatus: InvestigationResultStatus;
  facilityOrLab: string;
  contactNumber: string;
  followUpAction: string;
  notes: string;
}

function createEmptyDraft(): InvestigationDraft {
  return {
    investigationType: "HAEMOGLOBIN",
    datePerformed: "",
    resultValue: "",
    resultUnit: "",
    resultStatus: "NORMAL",
    facilityOrLab: "",
    contactNumber: "",
    followUpAction: "",
    notes: "",
  };
}

function draftFromItem(
  item: SerializedAntenatalInvestigation,
): InvestigationDraft {
  return {
    investigationType: item.investigationType,
    datePerformed: item.datePerformed,
    resultValue: item.resultValue ?? "",
    resultUnit: item.resultUnit ?? "",
    resultStatus: item.resultStatus,
    facilityOrLab: item.facilityOrLab ?? "",
    contactNumber: item.contactNumber !== null ? String(item.contactNumber) : "",
    followUpAction: item.followUpAction ?? "",
    notes: item.notes ?? "",
  };
}

function serializeDraft(draft: InvestigationDraft) {
  const contactNum = draft.contactNumber.trim()
    ? Number.parseInt(draft.contactNumber, 10)
    : null;
  return {
    investigationType: draft.investigationType,
    datePerformed: draft.datePerformed.trim(),
    resultValue:
      draft.resultValue.trim().length > 0 ? draft.resultValue.trim() : null,
    resultUnit:
      draft.resultUnit.trim().length > 0 ? draft.resultUnit.trim() : null,
    resultStatus: draft.resultStatus,
    facilityOrLab:
      draft.facilityOrLab.trim().length > 0 ? draft.facilityOrLab.trim() : null,
    contactNumber:
      contactNum !== null && Number.isInteger(contactNum) ? contactNum : null,
    followUpAction:
      draft.followUpAction.trim().length > 0
        ? draft.followUpAction.trim()
        : null,
    notes: draft.notes.trim().length > 0 ? draft.notes.trim() : null,
  };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface AntenatalInvestigationsSectionProps {
  mode: "clinic" | "mother";
  pregnancyId: string;
  items: ReadonlyArray<SerializedAntenatalInvestigation>;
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

export function AntenatalInvestigationsSection({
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
}: AntenatalInvestigationsSectionProps) {
  const copy = en.clinicClinical.investigations;
  const nr = en.clinicClinical.notRecorded;

  const currentItems = items.filter((item) => item.isCurrent);
  const historyItems = items.filter((item) => !item.isCurrent);

  const [showAdd, setShowAdd] = useState(false);
  const [addDraft, setAddDraft] = useState<InvestigationDraft>(createEmptyDraft);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrDraft, setCorrDraft] =
    useState<InvestigationDraft>(createEmptyDraft);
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

  function canCorrect(item: SerializedAntenatalInvestigation): boolean {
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

  function canVerify(item: SerializedAntenatalInvestigation): boolean {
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
          recordType: "ANTENATAL_INVESTIGATION",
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
    draft: InvestigationDraft,
    setDraft: (next: InvestigationDraft) => void,
  ) {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-type`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.typeLabel}
          </label>
          <select
            id={`${idPrefix}-type`}
            value={draft.investigationType}
            onChange={(e) =>
              setDraft({
                ...draft,
                investigationType: e.target.value as AntenatalInvestigationType,
              })
            }
            className="mh-input mt-1"
          >
            {ANTENATAL_INVESTIGATION_TYPES.map((code) => (
              <option key={code} value={code}>
                {ANTENATAL_INVESTIGATION_LABELS[code]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-date`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.datePerformedLabel}
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            required
            value={draft.datePerformed}
            onChange={(e) =>
              setDraft({ ...draft, datePerformed: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-status`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.resultStatusLabel}
          </label>
          <select
            id={`${idPrefix}-status`}
            value={draft.resultStatus}
            onChange={(e) =>
              setDraft({
                ...draft,
                resultStatus: e.target.value as InvestigationResultStatus,
              })
            }
            className="mh-input mt-1"
          >
            {INVESTIGATION_RESULT_STATUSES.map((st) => (
              <option key={st} value={st}>
                {INVESTIGATION_RESULT_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-val`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.resultValueLabel}
          </label>
          <input
            id={`${idPrefix}-val`}
            type="text"
            value={draft.resultValue}
            placeholder={copy.resultValuePlaceholder}
            onChange={(e) =>
              setDraft({ ...draft, resultValue: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-unit`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.resultUnitLabel}
          </label>
          <input
            id={`${idPrefix}-unit`}
            type="text"
            value={draft.resultUnit}
            placeholder={copy.resultUnitPlaceholder}
            onChange={(e) => setDraft({ ...draft, resultUnit: e.target.value })}
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-lab`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.facilityOrLabLabel}
          </label>
          <input
            id={`${idPrefix}-lab`}
            type="text"
            value={draft.facilityOrLab}
            onChange={(e) =>
              setDraft({ ...draft, facilityOrLab: e.target.value })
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
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {ANC_CONTACT_NUMBERS.map((n) => (
              <option key={n} value={String(n)}>
                {en.pregnancy.detail.contactPrefix} {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-followup`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.followUpActionLabel}
          </label>
          <input
            id={`${idPrefix}-followup`}
            type="text"
            value={draft.followUpAction}
            onChange={(e) =>
              setDraft({ ...draft, followUpAction: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div className="sm:col-span-3">
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.notesLabel}
          </label>
          <input
            id={`${idPrefix}-notes`}
            type="text"
            value={draft.notes}
            onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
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
          {renderFormFields("inv-add", addDraft, setAddDraft)}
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
                      {ANTENATAL_INVESTIGATION_LABELS[item.investigationType]}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {INVESTIGATION_RESULT_STATUS_LABELS[item.resultStatus]}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.currentBadge}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                    {item.datePerformed}
                  </span>
                </div>

                <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.resultValueLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.resultValue
                        ? `${item.resultValue}${item.resultUnit ? ` ${item.resultUnit}` : ""}`
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.facilityOrLabLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.facilityOrLab ?? nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.contactNumberLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.contactNumber !== null
                        ? `${en.pregnancy.detail.contactPrefix} ${item.contactNumber}`
                        : nr}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.followUpActionLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {item.followUpAction ?? nr}
                    </dd>
                  </div>
                </dl>

                {item.notes ? (
                  <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                    <strong className="text-[var(--brand-plum)]">
                      {copy.notesLabel}:
                    </strong>{" "}
                    {item.notes}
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
                      `inv-corr-${item.entryId}`,
                      corrDraft,
                      setCorrDraft,
                    )}
                    <div>
                      <label
                        htmlFor={`inv-corr-reason-${item.entryId}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`inv-corr-reason-${item.entryId}`}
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
                      {ANTENATAL_INVESTIGATION_LABELS[item.investigationType]} ·{" "}
                      {item.datePerformed} ·{" "}
                      {INVESTIGATION_RESULT_STATUS_LABELS[item.resultStatus]}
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
