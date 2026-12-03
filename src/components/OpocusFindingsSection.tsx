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
  hasAbnormalOpocusFinding,
  OPOCUS_FOLLOW_UP_LABELS,
  OPOCUS_FOLLOW_UP_OPTIONS,
  type OpocusFollowUpOption,
  type SerializedOpocusFinding,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";

interface OpocusDraft {
  trimester: number;
  examDate: string;
  contactNumber: string;
  singleFetusNormal: string;
  fetusCount: string;
  placentaFundalNormal: string;
  placentaLocation: string;
  presentationCephalicNormal: string;
  fetalPresentation: string;
  lieLongitudinalNormal: string;
  fetalLie: string;
  sdvpNormal: string;
  sdvpCm: string;
  fhrNormal: string;
  fhrBpm: string;
  biometricsCorrelateNormal: string;
  followUpCare: OpocusFollowUpOption;
  notes: string;
}

function boolToStr(v: boolean | null): string {
  if (v === true) return "true";
  if (v === false) return "false";
  return "";
}

function strToBool(v: string): boolean | null {
  if (v === "true") return true;
  if (v === "false") return false;
  return null;
}

function strToNum(v: string): number | null {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

function strToInt(v: string): number | null {
  const n = strToNum(v);
  return n !== null ? Math.trunc(n) : null;
}

function createEmptyDraft(): OpocusDraft {
  return {
    trimester: 2,
    examDate: "",
    contactNumber: "",
    singleFetusNormal: "",
    fetusCount: "",
    placentaFundalNormal: "",
    placentaLocation: "",
    presentationCephalicNormal: "",
    fetalPresentation: "",
    lieLongitudinalNormal: "",
    fetalLie: "",
    sdvpNormal: "",
    sdvpCm: "",
    fhrNormal: "",
    fhrBpm: "",
    biometricsCorrelateNormal: "",
    followUpCare: "ROUTINE_ANC",
    notes: "",
  };
}

function draftFromItem(item: SerializedOpocusFinding): OpocusDraft {
  return {
    trimester: item.trimester,
    examDate: item.examDate,
    contactNumber: item.contactNumber !== null ? String(item.contactNumber) : "",
    singleFetusNormal: boolToStr(item.singleFetusNormal),
    fetusCount: item.fetusCount !== null ? String(item.fetusCount) : "",
    placentaFundalNormal: boolToStr(item.placentaFundalNormal),
    placentaLocation: item.placentaLocation ?? "",
    presentationCephalicNormal: boolToStr(item.presentationCephalicNormal),
    fetalPresentation: item.fetalPresentation ?? "",
    lieLongitudinalNormal: boolToStr(item.lieLongitudinalNormal),
    fetalLie: item.fetalLie ?? "",
    sdvpNormal: boolToStr(item.sdvpNormal),
    sdvpCm: item.sdvpCm !== null ? String(item.sdvpCm) : "",
    fhrNormal: boolToStr(item.fhrNormal),
    fhrBpm: item.fhrBpm !== null ? String(item.fhrBpm) : "",
    biometricsCorrelateNormal: boolToStr(item.biometricsCorrelateNormal),
    followUpCare: item.followUpCare,
    notes: item.notes ?? "",
  };
}

function serializeDraft(draft: OpocusDraft) {
  return {
    trimester: draft.trimester,
    examDate: draft.examDate.trim(),
    contactNumber: strToInt(draft.contactNumber),
    singleFetusNormal: strToBool(draft.singleFetusNormal),
    fetusCount: strToInt(draft.fetusCount),
    placentaFundalNormal: strToBool(draft.placentaFundalNormal),
    placentaLocation:
      draft.placentaLocation.trim().length > 0
        ? draft.placentaLocation.trim()
        : null,
    presentationCephalicNormal: strToBool(draft.presentationCephalicNormal),
    fetalPresentation:
      draft.fetalPresentation.trim().length > 0
        ? draft.fetalPresentation.trim()
        : null,
    lieLongitudinalNormal: strToBool(draft.lieLongitudinalNormal),
    fetalLie: draft.fetalLie.trim().length > 0 ? draft.fetalLie.trim() : null,
    sdvpNormal: strToBool(draft.sdvpNormal),
    sdvpCm: strToNum(draft.sdvpCm),
    fhrNormal: strToBool(draft.fhrNormal),
    fhrBpm: strToInt(draft.fhrBpm),
    biometricsCorrelateNormal: strToBool(draft.biometricsCorrelateNormal),
    followUpCare: draft.followUpCare,
    notes: draft.notes.trim().length > 0 ? draft.notes.trim() : null,
  };
}

function trimesterLabel(trimester: number): string {
  const c = en.clinicClinical.opocus;
  if (trimester === 1) return c.trimester1;
  if (trimester === 2) return c.trimester2;
  return c.trimester3;
}

function formatCheckValue(v: boolean | null): string {
  if (v === true) return en.clinicClinical.opocus.checkYes;
  if (v === false) return en.clinicClinical.opocus.checkNo;
  return en.clinicClinical.notRecorded;
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface OpocusFindingsSectionProps {
  mode: "clinic" | "mother";
  pregnancyId: string;
  items: ReadonlyArray<SerializedOpocusFinding>;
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

export function OpocusFindingsSection({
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
}: OpocusFindingsSectionProps) {
  const copy = en.clinicClinical.opocus;
  const unset = en.clinicClinical.ancFields.unsetOption;

  const currentItems = items.filter((item) => item.isCurrent);
  const historyItems = items.filter((item) => !item.isCurrent);

  const [showAdd, setShowAdd] = useState(false);
  const [addDraft, setAddDraft] = useState<OpocusDraft>(createEmptyDraft);
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrDraft, setCorrDraft] = useState<OpocusDraft>(createEmptyDraft);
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

  function canCorrect(item: SerializedOpocusFinding): boolean {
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

  function canVerify(item: SerializedOpocusFinding): boolean {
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
          recordType: "OPOCUS_FINDING",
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
    draft: OpocusDraft,
    setDraft: (next: OpocusDraft) => void,
  ) {
    const showReferralNotice = hasAbnormalOpocusFinding({
      singleFetusNormal: strToBool(draft.singleFetusNormal),
      placentaFundalNormal: strToBool(draft.placentaFundalNormal),
      presentationCephalicNormal: strToBool(draft.presentationCephalicNormal),
      lieLongitudinalNormal: strToBool(draft.lieLongitudinalNormal),
      sdvpNormal: strToBool(draft.sdvpNormal),
      fhrNormal: strToBool(draft.fhrNormal),
      biometricsCorrelateNormal: strToBool(draft.biometricsCorrelateNormal),
    });

    return (
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-tri`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.trimesterLabel}
            </label>
            <select
              id={`${idPrefix}-tri`}
              value={draft.trimester}
              onChange={(e) =>
                setDraft({ ...draft, trimester: Number(e.target.value) })
              }
              className="mh-input mt-1"
            >
              <option value={1}>{copy.trimester1}</option>
              <option value={2}>{copy.trimester2}</option>
              <option value={3}>{copy.trimester3}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-date`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.examDateLabel}
            </label>
            <input
              id={`${idPrefix}-date`}
              type="date"
              required
              value={draft.examDate}
              onChange={(e) => setDraft({ ...draft, examDate: e.target.value })}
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
              <option value="">{unset}</option>
              {ANC_CONTACT_NUMBERS.map((n) => (
                <option key={n} value={String(n)}>
                  {en.pregnancy.detail.contactPrefix} {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 7 MOH216 Page 11 Checks + Paired Measurements */}
        <div className="grid gap-3 rounded-xl border border-[#230A49]/10 bg-white p-3.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-single`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.singleFetusLabel}
            </label>
            <select
              id={`${idPrefix}-single`}
              value={draft.singleFetusNormal}
              onChange={(e) =>
                setDraft({ ...draft, singleFetusNormal: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-fcount`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.fetusCountLabel}
            </label>
            <input
              id={`${idPrefix}-fcount`}
              type="number"
              min={1}
              max={6}
              value={draft.fetusCount}
              onChange={(e) =>
                setDraft({ ...draft, fetusCount: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-plac-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.placentaFundalLabel}
            </label>
            <select
              id={`${idPrefix}-plac-ok`}
              value={draft.placentaFundalNormal}
              onChange={(e) =>
                setDraft({ ...draft, placentaFundalNormal: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-plac-loc`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.placentaLocationLabel}
            </label>
            <input
              id={`${idPrefix}-plac-loc`}
              type="text"
              value={draft.placentaLocation}
              onChange={(e) =>
                setDraft({ ...draft, placentaLocation: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-pres-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.presentationCephalicLabel}
            </label>
            <select
              id={`${idPrefix}-pres-ok`}
              value={draft.presentationCephalicNormal}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  presentationCephalicNormal: e.target.value,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-pres-val`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.fetalPresentationLabel}
            </label>
            <input
              id={`${idPrefix}-pres-val`}
              type="text"
              value={draft.fetalPresentation}
              onChange={(e) =>
                setDraft({ ...draft, fetalPresentation: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-lie-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.lieLongitudinalLabel}
            </label>
            <select
              id={`${idPrefix}-lie-ok`}
              value={draft.lieLongitudinalNormal}
              onChange={(e) =>
                setDraft({ ...draft, lieLongitudinalNormal: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-lie-val`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.fetalLieLabel}
            </label>
            <input
              id={`${idPrefix}-lie-val`}
              type="text"
              value={draft.fetalLie}
              onChange={(e) => setDraft({ ...draft, fetalLie: e.target.value })}
              className="mh-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-sdvp-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.sdvpNormalLabel}
            </label>
            <select
              id={`${idPrefix}-sdvp-ok`}
              value={draft.sdvpNormal}
              onChange={(e) =>
                setDraft({ ...draft, sdvpNormal: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-sdvp-cm`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.sdvpCmLabel}
            </label>
            <input
              id={`${idPrefix}-sdvp-cm`}
              type="number"
              step="0.1"
              value={draft.sdvpCm}
              onChange={(e) => setDraft({ ...draft, sdvpCm: e.target.value })}
              className="mh-input mt-1"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-fhr-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.fhrNormalLabel}
            </label>
            <select
              id={`${idPrefix}-fhr-ok`}
              value={draft.fhrNormal}
              onChange={(e) =>
                setDraft({ ...draft, fhrNormal: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-fhr-bpm`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.fhrBpmLabel}
            </label>
            <input
              id={`${idPrefix}-fhr-bpm`}
              type="number"
              value={draft.fhrBpm}
              onChange={(e) => setDraft({ ...draft, fhrBpm: e.target.value })}
              className="mh-input mt-1"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor={`${idPrefix}-bio-ok`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.biometricsCorrelateLabel}
            </label>
            <select
              id={`${idPrefix}-bio-ok`}
              value={draft.biometricsCorrelateNormal}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  biometricsCorrelateNormal: e.target.value,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{unset}</option>
              <option value="true">{copy.checkYes}</option>
              <option value="false">{copy.checkNo}</option>
            </select>
          </div>
        </div>

        {showReferralNotice ? (
          <p className="rounded-xl border border-[#5B21B6]/25 bg-white px-3.5 py-2.5 text-xs font-semibold text-[var(--brand-plum)]">
            {copy.abnormalReferralBanner}
          </p>
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-followup`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {copy.followUpCareLabel}
            </label>
            <select
              id={`${idPrefix}-followup`}
              value={draft.followUpCare}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  followUpCare: e.target.value as OpocusFollowUpOption,
                })
              }
              className="mh-input mt-1"
            >
              {OPOCUS_FOLLOW_UP_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {OPOCUS_FOLLOW_UP_LABELS[opt]}
                </option>
              ))}
            </select>
          </div>
          <div>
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
          {renderFormFields("opocus-add", addDraft, setAddDraft)}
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
            const abnormal = hasAbnormalOpocusFinding(item);
            return (
              <article
                key={item.entryId}
                className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {trimesterLabel(item.trimester)}
                      {item.contactNumber !== null
                        ? ` · ${en.pregnancy.detail.contactPrefix} ${item.contactNumber}`
                        : ""}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {OPOCUS_FOLLOW_UP_LABELS[item.followUpCare]}
                    </span>
                    <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.currentBadge}
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                    {item.examDate}
                  </span>
                </div>

                <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.singleFetusLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.singleFetusNormal)}
                      {item.fetusCount !== null ? ` (${item.fetusCount})` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.placentaFundalLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.placentaFundalNormal)}
                      {item.placentaLocation ? ` · ${item.placentaLocation}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.presentationCephalicLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.presentationCephalicNormal)}
                      {item.fetalPresentation
                        ? ` · ${item.fetalPresentation}`
                        : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.lieLongitudinalLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.lieLongitudinalNormal)}
                      {item.fetalLie ? ` · ${item.fetalLie}` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.sdvpNormalLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.sdvpNormal)}
                      {item.sdvpCm !== null ? ` (${item.sdvpCm} cm)` : ""}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[var(--text-muted)]">
                      {copy.fhrNormalLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.fhrNormal)}
                      {item.fhrBpm !== null ? ` (${item.fhrBpm} bpm)` : ""}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-[var(--text-muted)]">
                      {copy.biometricsCorrelateLabel}
                    </dt>
                    <dd className="font-semibold text-[var(--text-charcoal)]">
                      {formatCheckValue(item.biometricsCorrelateNormal)}
                    </dd>
                  </div>
                </dl>

                {abnormal ? (
                  <p className="mt-2.5 rounded-xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] px-3 py-2 text-xs font-semibold text-[var(--brand-plum)]">
                    {copy.abnormalReferralBanner}
                  </p>
                ) : null}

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
                      `opocus-corr-${item.entryId}`,
                      corrDraft,
                      setCorrDraft,
                    )}
                    <div>
                      <label
                        htmlFor={`opocus-corr-reason-${item.entryId}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`opocus-corr-reason-${item.entryId}`}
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
                      {trimesterLabel(item.trimester)} · {item.examDate} ·{" "}
                      {OPOCUS_FOLLOW_UP_LABELS[item.followUpCare]}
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
