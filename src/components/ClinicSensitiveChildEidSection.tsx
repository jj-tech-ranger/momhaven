"use client";

import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Lock,
  PencilLine,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { ProvenancePills } from "@/components/ClinicalProvenanceControls";
import { en } from "@/lib/i18n";
import {
  EID_RESULT_LABELS,
  EID_RESULTS,
  EID_RISK_CATEGORY_LABELS,
  EID_RISK_CATEGORIES,
  EID_TEST_MILESTONE_LABELS,
  EID_TEST_MILESTONES,
  type EidResult,
  type EidRiskCategory,
  type EidTestMilestone,
  type SerializedExposedInfantEid,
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

function formatYesNo(val: boolean | null, nr: string): string {
  if (val === true) return en.clinicClinical.yesOption;
  if (val === false) return en.clinicClinical.noOption;
  return nr;
}

interface EidDraft {
  testMilestone: EidTestMilestone;
  sampleDate: string;
  result: EidResult;
  riskCategory: EidRiskCategory | "";
  arvProphylaxisRegimen: string;
  ctxProphylaxisStarted: TriState;
  hepBBirthDoseGiven: TriState;
  hepBImmunoglobulinGiven: TriState;
  notes: string;
}

function createEmptyEidDraft(): EidDraft {
  return {
    testMilestone: "BIRTH_DNA_PCR_1",
    sampleDate: "",
    result: "PENDING",
    riskCategory: "",
    arvProphylaxisRegimen: "",
    ctxProphylaxisStarted: "",
    hepBBirthDoseGiven: "",
    hepBImmunoglobulinGiven: "",
    notes: "",
  };
}

function draftFromItem(item: SerializedExposedInfantEid): EidDraft {
  return {
    testMilestone: item.testMilestone,
    sampleDate: item.sampleDate,
    result: item.result,
    riskCategory: item.riskCategory ?? "",
    arvProphylaxisRegimen: item.arvProphylaxisRegimen ?? "",
    ctxProphylaxisStarted: boolToTri(item.ctxProphylaxisStarted),
    hepBBirthDoseGiven: boolToTri(item.hepBBirthDoseGiven),
    hepBImmunoglobulinGiven: boolToTri(item.hepBImmunoglobulinGiven),
    notes: item.notes ?? "",
  };
}

function serializeDraft(draft: EidDraft) {
  return {
    testMilestone: draft.testMilestone,
    sampleDate: draft.sampleDate.trim(),
    result: draft.result,
    riskCategory: draft.riskCategory || null,
    arvProphylaxisRegimen: draft.arvProphylaxisRegimen.trim() || null,
    ctxProphylaxisStarted: triToBool(draft.ctxProphylaxisStarted),
    hepBBirthDoseGiven: triToBool(draft.hepBBirthDoseGiven),
    hepBImmunoglobulinGiven: triToBool(draft.hepBImmunoglobulinGiven),
    notes: draft.notes.trim() || null,
  };
}

interface SensitiveChildResponse {
  data?: {
    exposedInfantEids: SerializedExposedInfantEid[];
  };
  error?: { message?: string };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface ClinicSensitiveChildEidSectionProps {
  childId: string;
  clinicId: string;
  isActive: boolean;
  isDesignatedVerifier: boolean;
  activeCorrectEntryId?: string | null;
  activeRequestId?: string | null;
  onClearActiveCorrection?: () => void;
  onNotice?: (message: string) => void;
  onError?: (message: string | null) => void;
}

export function ClinicSensitiveChildEidSection({
  childId,
  clinicId,
  isActive,
  isDesignatedVerifier,
  activeCorrectEntryId = null,
  activeRequestId = null,
  onClearActiveCorrection,
  onNotice,
  onError,
}: ClinicSensitiveChildEidSectionProps) {
  const copy = en.clinicClinical.sensitiveChild;
  const nr = en.clinicClinical.notRecorded;

  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [items, setItems] = useState<SerializedExposedInfantEid[]>([]);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [addDraft, setAddDraft] = useState<EidDraft>(createEmptyEidDraft);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrDraft, setCorrDraft] = useState<EidDraft>(createEmptyEidDraft);
  const [corrReason, setCorrReason] = useState("");
  const [corrSaving, setCorrSaving] = useState(false);

  if (
    isOpen &&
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

  const allPredecessors = new Set<string>(
    items
      .map((i) => i.predecessorEntryId)
      .filter((id): id is string => id !== null),
  );

  async function loadSensitiveData() {
    setLoading(true);
    setLocalError(null);
    onError?.(null);

    try {
      const response = await fetch(`/api/clinic/children/${childId}/sensitive`, {
        method: "GET",
        cache: "no-store",
      });
      const payload = (await response
        .json()
        .catch(() => null)) as SensitiveChildResponse | null;

      if (!response.ok || !payload?.data) {
        setLocalError(payload?.error?.message ?? en.common.unexpectedError);
        return;
      }

      setItems(payload.data.exposedInfantEids);
      setIsOpen(true);
    } catch {
      setLocalError(en.common.networkError);
    } finally {
      setLoading(false);
    }
  }

  function handleHide() {
    setIsOpen(false);
    setItems([]);
    setShowAdd(false);
    setCorrectingId(null);
    setLocalError(null);
  }

  async function handleVerify(entryId: string) {
    if (verifyingId) return;
    setVerifyingId(entryId);
    setLocalError(null);
    onError?.(null);

    try {
      const response = await fetch(`/api/clinic/entries/${entryId}/verify`, {
        method: "POST",
      });
      if (response.ok) {
        onNotice?.(en.clinicClinical.verifiedNotice);
        await loadSensitiveData();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setLocalError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setLocalError(en.common.networkError);
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setLocalError(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "EXPOSED_INFANT_EID",
          childId,
          ...serializeDraft(addDraft),
        }),
      });
      if (response.ok) {
        setShowAdd(false);
        setAddDraft(createEmptyEidDraft());
        onNotice?.(en.clinicClinical.entrySavedNotice);
        await loadSensitiveData();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setLocalError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setLocalError(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  async function handleCorrect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingId || corrSaving) return;
    setCorrSaving(true);
    setLocalError(null);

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
        await loadSensitiveData();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setLocalError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setLocalError(en.common.networkError);
    } finally {
      setCorrSaving(false);
    }
  }

  function renderFields(
    idPrefix: string,
    draft: EidDraft,
    setDraft: (next: EidDraft) => void,
  ) {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`${idPrefix}-milestone`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.testMilestoneLabel}
          </label>
          <select
            id={`${idPrefix}-milestone`}
            value={draft.testMilestone}
            onChange={(e) =>
              setDraft({
                ...draft,
                testMilestone: e.target.value as EidTestMilestone,
              })
            }
            className="mh-input mt-1"
          >
            {EID_TEST_MILESTONES.map((m) => (
              <option key={m} value={m}>
                {EID_TEST_MILESTONE_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-sampleDate`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.sampleDateLabel}
          </label>
          <input
            id={`${idPrefix}-sampleDate`}
            type="date"
            required
            value={draft.sampleDate}
            onChange={(e) => setDraft({ ...draft, sampleDate: e.target.value })}
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-result`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.resultLabel}
          </label>
          <select
            id={`${idPrefix}-result`}
            value={draft.result}
            onChange={(e) =>
              setDraft({ ...draft, result: e.target.value as EidResult })
            }
            className="mh-input mt-1"
          >
            {EID_RESULTS.map((r) => (
              <option key={r} value={r}>
                {EID_RESULT_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-risk`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.riskCategoryLabel}
          </label>
          <select
            id={`${idPrefix}-risk`}
            value={draft.riskCategory}
            onChange={(e) =>
              setDraft({
                ...draft,
                riskCategory: e.target.value as EidRiskCategory | "",
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {EID_RISK_CATEGORIES.map((r) => (
              <option key={r} value={r}>
                {EID_RISK_CATEGORY_LABELS[r]}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-arv`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.arvProphylaxisLabel}
          </label>
          <input
            id={`${idPrefix}-arv`}
            type="text"
            value={draft.arvProphylaxisRegimen}
            onChange={(e) =>
              setDraft({ ...draft, arvProphylaxisRegimen: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-ctx`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.ctxStartedLabel}
          </label>
          <select
            id={`${idPrefix}-ctx`}
            value={draft.ctxProphylaxisStarted}
            onChange={(e) =>
              setDraft({
                ...draft,
                ctxProphylaxisStarted: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-hepBDose`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.hepBBirthDoseLabel}
          </label>
          <select
            id={`${idPrefix}-hepBDose`}
            value={draft.hepBBirthDoseGiven}
            onChange={(e) =>
              setDraft({
                ...draft,
                hepBBirthDoseGiven: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-hepBIg`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.hepBIgLabel}
          </label>
          <select
            id={`${idPrefix}-hepBIg`}
            value={draft.hepBImmunoglobulinGiven}
            onChange={(e) =>
              setDraft({
                ...draft,
                hepBImmunoglobulinGiven: e.target.value as TriState,
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            <option value="true">{en.clinicClinical.yesOption}</option>
            <option value="false">{en.clinicClinical.noOption}</option>
          </select>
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

  const currentItems = items.filter((i) => i.isCurrent);
  const historyItems = items.filter((i) => !i.isCurrent);

  return (
    <section
      aria-labelledby="restricted-child-eid-heading"
      className="mh-card border border-[#5B21B6]/25 p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Lock
              className="h-4 w-4 text-[var(--brand-purple)]"
              aria-hidden="true"
            />
            <h2
              id="restricted-child-eid-heading"
              className="text-lg font-bold text-[var(--brand-plum)]"
            >
              {copy.heading}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            {copy.subtitle}
          </p>
        </div>

        {!isOpen ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadSensitiveData()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-plum)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
          >
            <Lock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{loading ? copy.loadingButton : copy.openButton}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleHide}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#230A49]/20 bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.hideButton}</span>
          </button>
        )}
      </div>

      {localError ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          {localError}
        </p>
      ) : null}

      {isOpen ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] px-3.5 py-2.5">
            <p className="text-xs text-[var(--brand-plum)]">
              {copy.auditedNotice}
            </p>
            {isActive && !showAdd ? (
              <button
                type="button"
                onClick={() => {
                  setAddDraft(createEmptyEidDraft());
                  setShowAdd(true);
                  setLocalError(null);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copy.addButton}</span>
              </button>
            ) : null}
          </div>

          {isActive && showAdd ? (
            <form
              onSubmit={handleAdd}
              noValidate
              className="space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
            >
              {renderFields("eid-add", addDraft, setAddDraft)}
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
            <p className="text-sm text-[var(--text-muted)]">{copy.empty}</p>
          ) : (
            <div className="space-y-3">
              {currentItems.map((item) => {
                const isCorrecting = correctingId === item.entryId;
                const canCorrectItem =
                  item.isCurrent &&
                  !allPredecessors.has(item.entryId) &&
                  item.origin === "CLINIC_RECORDED" &&
                  item.creatingClinicId === clinicId;
                const canVerifyItem =
                  isDesignatedVerifier &&
                  item.isCurrent &&
                  !allPredecessors.has(item.entryId) &&
                  item.origin === "CLINIC_RECORDED" &&
                  item.creatingClinicId === clinicId &&
                  item.verificationStatus === "UNVERIFIED";

                return (
                  <article
                    key={item.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                          {EID_TEST_MILESTONE_LABELS[item.testMilestone]}
                        </h3>
                        <span className="rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                          {EID_RESULT_LABELS[item.result]}
                        </span>
                        <span className="rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                          {en.pregnancy.detail.currentBadge}
                        </span>
                      </div>
                      <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                        {item.sampleDate}
                      </span>
                    </div>

                    <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {copy.riskCategoryLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.riskCategory
                            ? EID_RISK_CATEGORY_LABELS[item.riskCategory]
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {copy.arvProphylaxisLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.arvProphylaxisRegimen ?? nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {copy.ctxStartedLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {formatYesNo(item.ctxProphylaxisStarted, nr)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {copy.hepBBirthDoseLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {formatYesNo(item.hepBBirthDoseGiven, nr)}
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

                    {!isCorrecting ? (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {canCorrectItem ? (
                          <button
                            type="button"
                            onClick={() => {
                              setCorrectingId(item.entryId);
                              setLinkedRequestId(null);
                              setCorrDraft(draftFromItem(item));
                              setCorrReason("");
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
                        {canVerifyItem ? (
                          <button
                            type="button"
                            disabled={verifyingId === item.entryId}
                            onClick={() => void handleVerify(item.entryId)}
                            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                          >
                            <ShieldCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>
                              {verifyingId === item.entryId
                                ? en.clinicClinical.verifyingButton
                                : en.clinicClinical.verifyButton}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    ) : (
                      <form
                        onSubmit={handleCorrect}
                        noValidate
                        className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                      >
                        {renderFields(
                          `eid-corr-${item.entryId}`,
                          corrDraft,
                          setCorrDraft,
                        )}
                        <div>
                          <label
                            htmlFor={`eid-reason-${item.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.correctionReasonLabel}
                          </label>
                          <input
                            id={`eid-reason-${item.entryId}`}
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
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {historyItems.length > 0 ? (
            <div>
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
                          {EID_TEST_MILESTONE_LABELS[item.testMilestone]} —{" "}
                          {item.sampleDate}
                        </span>
                        <span className="rounded-full bg-[var(--surface-lavender)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-plum)]">
                          {en.pregnancy.detail.supersededBadge}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--text-muted)]">
                        {EID_RESULT_LABELS[item.result]}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
