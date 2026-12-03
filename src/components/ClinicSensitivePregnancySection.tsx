"use client";

import {
  ChevronDown,
  ChevronUp,
  EyeOff,
  Lock,
  PencilLine,
  Plus,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { ProvenancePills } from "@/components/ClinicalProvenanceControls";
import { ANC_CONTACT_NUMBERS } from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";
import {
  IPV_DISCLOSURE_STATUS_LABELS,
  IPV_DISCLOSURE_STATUSES,
  IPV_ENCOUNTER_CONTEXT_LABELS,
  IPV_ENCOUNTER_CONTEXTS,
  type IpvDisclosureStatus,
  type IpvEncounterContext,
  SEROLOGY_RESULT_LABELS,
  SEROLOGY_RESULT_OPTIONS,
  SEROLOGY_TIMEPOINT_LABELS,
  SEROLOGY_TIMEPOINTS,
  type SerializedConfidentialIpvAssessment,
  type SerializedSerologyFollowup,
  type SerologyResultOption,
  type SerologyTimepoint,
  VIRAL_LOAD_STAGE_LABELS,
  VIRAL_LOAD_STAGES,
  type ViralLoadStage,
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

interface SerologyDraft {
  timepoint: SerologyTimepoint;
  testDate: string;
  hivResult: SerologyResultOption | "";
  syphilisResult: SerologyResultOption | "";
  hepatitisBResult: SerologyResultOption | "";
  prepEligibilityAssessed: TriState;
  dateTestedPositive: string;
  dateArtInitiated: string;
  artRegimen: string;
  viralLoadStage: ViralLoadStage | "";
  viralLoadDate: string;
  viralLoadResult: string;
  infantFeedingCounselled: TriState;
  exclusiveBfCounselled: TriState;
  earlyInitiationCounselled: TriState;
  notes: string;
}

function createEmptySerologyDraft(): SerologyDraft {
  return {
    timepoint: "THIRD_TRIMESTER",
    testDate: "",
    hivResult: "",
    syphilisResult: "",
    hepatitisBResult: "",
    prepEligibilityAssessed: "",
    dateTestedPositive: "",
    dateArtInitiated: "",
    artRegimen: "",
    viralLoadStage: "",
    viralLoadDate: "",
    viralLoadResult: "",
    infantFeedingCounselled: "",
    exclusiveBfCounselled: "",
    earlyInitiationCounselled: "",
    notes: "",
  };
}

function serologyDraftFromItem(item: SerializedSerologyFollowup): SerologyDraft {
  return {
    timepoint: item.timepoint,
    testDate: item.testDate,
    hivResult: item.hivResult ?? "",
    syphilisResult: item.syphilisResult ?? "",
    hepatitisBResult: item.hepatitisBResult ?? "",
    prepEligibilityAssessed: boolToTri(item.prepEligibilityAssessed),
    dateTestedPositive: item.dateTestedPositive ?? "",
    dateArtInitiated: item.dateArtInitiated ?? "",
    artRegimen: item.artRegimen ?? "",
    viralLoadStage: item.viralLoadStage ?? "",
    viralLoadDate: item.viralLoadDate ?? "",
    viralLoadResult: item.viralLoadResult ?? "",
    infantFeedingCounselled: boolToTri(item.infantFeedingCounselled),
    exclusiveBfCounselled: boolToTri(item.exclusiveBfCounselled),
    earlyInitiationCounselled: boolToTri(item.earlyInitiationCounselled),
    notes: item.notes ?? "",
  };
}

function serializeSerologyDraft(draft: SerologyDraft) {
  return {
    timepoint: draft.timepoint,
    testDate: draft.testDate.trim(),
    hivResult: draft.hivResult || null,
    syphilisResult: draft.syphilisResult || null,
    hepatitisBResult: draft.hepatitisBResult || null,
    prepEligibilityAssessed: triToBool(draft.prepEligibilityAssessed),
    dateTestedPositive: draft.dateTestedPositive.trim() || null,
    dateArtInitiated: draft.dateArtInitiated.trim() || null,
    artRegimen: draft.artRegimen.trim() || null,
    viralLoadStage: draft.viralLoadStage || null,
    viralLoadDate: draft.viralLoadDate.trim() || null,
    viralLoadResult: draft.viralLoadResult.trim() || null,
    infantFeedingCounselled: triToBool(draft.infantFeedingCounselled),
    exclusiveBfCounselled: triToBool(draft.exclusiveBfCounselled),
    earlyInitiationCounselled: triToBool(draft.earlyInitiationCounselled),
    notes: draft.notes.trim() || null,
  };
}

interface IpvDraft {
  encounterContext: IpvEncounterContext;
  contactNumber: string;
  assessmentDate: string;
  screeningDone: boolean;
  disclosureStatus: IpvDisclosureStatus;
  safetyPlanDiscussed: TriState;
  referralOffered: TriState;
  referralDetails: string;
  clinicianNotes: string;
}

function createEmptyIpvDraft(): IpvDraft {
  return {
    encounterContext: "ANC",
    contactNumber: "",
    assessmentDate: "",
    screeningDone: true,
    disclosureStatus: "NO_DISCLOSURE",
    safetyPlanDiscussed: "",
    referralOffered: "",
    referralDetails: "",
    clinicianNotes: "",
  };
}

function ipvDraftFromItem(item: SerializedConfidentialIpvAssessment): IpvDraft {
  return {
    encounterContext: item.encounterContext,
    contactNumber:
      item.contactNumber !== null ? String(item.contactNumber) : "",
    assessmentDate: item.assessmentDate,
    screeningDone: item.screeningDone,
    disclosureStatus: item.disclosureStatus,
    safetyPlanDiscussed: boolToTri(item.safetyPlanDiscussed),
    referralOffered: boolToTri(item.referralOffered),
    referralDetails: item.referralDetails ?? "",
    clinicianNotes: item.clinicianNotes ?? "",
  };
}

function serializeIpvDraft(draft: IpvDraft) {
  const contactNum = draft.contactNumber.trim()
    ? Number.parseInt(draft.contactNumber, 10)
    : null;
  return {
    encounterContext: draft.encounterContext,
    contactNumber:
      contactNum !== null && Number.isInteger(contactNum) ? contactNum : null,
    assessmentDate: draft.assessmentDate.trim(),
    screeningDone: draft.screeningDone,
    disclosureStatus: draft.disclosureStatus,
    safetyPlanDiscussed: triToBool(draft.safetyPlanDiscussed),
    referralOffered: triToBool(draft.referralOffered),
    referralDetails: draft.referralDetails.trim() || null,
    clinicianNotes: draft.clinicianNotes.trim() || null,
  };
}

interface SensitivePregnancyResponse {
  data?: {
    serologyFollowups: SerializedSerologyFollowup[];
    confidentialIpvAssessments: SerializedConfidentialIpvAssessment[];
  };
  error?: { message?: string };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface ClinicSensitivePregnancySectionProps {
  pregnancyId: string;
  clinicId: string;
  isDesignatedVerifier: boolean;
  activeCorrectEntryId?: string | null;
  activeRequestId?: string | null;
  onClearActiveCorrection?: () => void;
  onNotice?: (message: string) => void;
  onError?: (message: string | null) => void;
}

export function ClinicSensitivePregnancySection({
  pregnancyId,
  clinicId,
  isDesignatedVerifier,
  activeCorrectEntryId = null,
  activeRequestId = null,
  onClearActiveCorrection,
  onNotice,
  onError,
}: ClinicSensitivePregnancySectionProps) {
  const copy = en.clinicClinical.sensitivePregnancy;
  const nr = en.clinicClinical.notRecorded;

  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [serologyItems, setSerologyItems] = useState<
    SerializedSerologyFollowup[]
  >([]);
  const [ipvItems, setIpvItems] = useState<
    SerializedConfidentialIpvAssessment[]
  >([]);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // Serology state
  const [showAddSerology, setShowAddSerology] = useState(false);
  const [addSerologyDraft, setAddSerologyDraft] = useState<SerologyDraft>(
    createEmptySerologyDraft,
  );
  const [savingSerology, setSavingSerology] = useState(false);
  const [showSerologyHistory, setShowSerologyHistory] = useState(false);
  const [correctingSerologyId, setCorrectingSerologyId] = useState<
    string | null
  >(null);
  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrSerologyDraft, setCorrSerologyDraft] = useState<SerologyDraft>(
    createEmptySerologyDraft,
  );
  const [corrSerologyReason, setCorrSerologyReason] = useState("");
  const [corrSerologySaving, setCorrSerologySaving] = useState(false);

  // IPV state
  const [showAddIpv, setShowAddIpv] = useState(false);
  const [addIpvDraft, setAddIpvDraft] =
    useState<IpvDraft>(createEmptyIpvDraft);
  const [savingIpv, setSavingIpv] = useState(false);
  const [showIpvHistory, setShowIpvHistory] = useState(false);
  const [correctingIpvId, setCorrectingIpvId] = useState<string | null>(null);
  const [corrIpvDraft, setCorrIpvDraft] =
    useState<IpvDraft>(createEmptyIpvDraft);
  const [corrIpvReason, setCorrIpvReason] = useState("");
  const [corrIpvSaving, setCorrIpvSaving] = useState(false);

  // Sync deep-link correction target once the restricted section has been explicitly opened
  if (
    isOpen &&
    activeCorrectEntryId &&
    activeCorrectEntryId !== syncedActiveEntryId
  ) {
    const matchSerology = serologyItems.find(
      (i) => i.entryId === activeCorrectEntryId,
    );
    if (matchSerology) {
      setSyncedActiveEntryId(activeCorrectEntryId);
      setCorrectingSerologyId(matchSerology.entryId);
      setLinkedRequestId(activeRequestId ?? null);
      setCorrSerologyDraft(serologyDraftFromItem(matchSerology));
      setCorrSerologyReason("");
    }
  }

  const allPredecessors = new Set<string>([
    ...serologyItems
      .map((s) => s.predecessorEntryId)
      .filter((id): id is string => id !== null),
    ...ipvItems
      .map((v) => v.predecessorEntryId)
      .filter((id): id is string => id !== null),
  ]);

  async function loadSensitiveData() {
    setLoading(true);
    setLocalError(null);
    onError?.(null);

    try {
      const response = await fetch(
        `/api/clinic/pregnancies/${pregnancyId}/sensitive`,
        {
          method: "GET",
          cache: "no-store",
        },
      );
      const payload = (await response
        .json()
        .catch(() => null)) as SensitivePregnancyResponse | null;

      if (!response.ok || !payload?.data) {
        setLocalError(payload?.error?.message ?? en.common.unexpectedError);
        return;
      }

      setSerologyItems(payload.data.serologyFollowups);
      setIpvItems(payload.data.confidentialIpvAssessments);
      setIsOpen(true);
    } catch {
      setLocalError(en.common.networkError);
    } finally {
      setLoading(false);
    }
  }

  function handleHide() {
    setIsOpen(false);
    setSerologyItems([]);
    setIpvItems([]);
    setShowAddSerology(false);
    setShowAddIpv(false);
    setCorrectingSerologyId(null);
    setCorrectingIpvId(null);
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

  async function handleAddSerology(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingSerology) return;
    setSavingSerology(true);
    setLocalError(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "SEROLOGY_FOLLOWUP",
          pregnancyId,
          ...serializeSerologyDraft(addSerologyDraft),
        }),
      });
      if (response.ok) {
        setShowAddSerology(false);
        setAddSerologyDraft(createEmptySerologyDraft());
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
      setSavingSerology(false);
    }
  }

  async function handleCorrectSerology(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingSerologyId || corrSerologySaving) return;
    setCorrSerologySaving(true);
    setLocalError(null);

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingSerologyId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrSerologyReason.trim(),
            correctionRequestId: linkedRequestId,
            payload: serializeSerologyDraft(corrSerologyDraft),
          }),
        },
      );
      if (response.ok) {
        setCorrectingSerologyId(null);
        setSyncedActiveEntryId(null);
        setLinkedRequestId(null);
        setCorrSerologyReason("");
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
      setCorrSerologySaving(false);
    }
  }

  async function handleAddIpv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingIpv) return;
    setSavingIpv(true);
    setLocalError(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "CONFIDENTIAL_IPV_ASSESSMENT",
          pregnancyId,
          ...serializeIpvDraft(addIpvDraft),
        }),
      });
      if (response.ok) {
        setShowAddIpv(false);
        setAddIpvDraft(createEmptyIpvDraft());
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
      setSavingIpv(false);
    }
  }

  async function handleCorrectIpv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingIpvId || corrIpvSaving) return;
    setCorrIpvSaving(true);
    setLocalError(null);

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingIpvId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrIpvReason.trim(),
            payload: serializeIpvDraft(corrIpvDraft),
          }),
        },
      );
      if (response.ok) {
        setCorrectingIpvId(null);
        setCorrIpvReason("");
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
      setCorrIpvSaving(false);
    }
  }

  function renderSerologyFields(
    idPrefix: string,
    draft: SerologyDraft,
    setDraft: (next: SerologyDraft) => void,
  ) {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`${idPrefix}-timepoint`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.timepointLabel}
          </label>
          <select
            id={`${idPrefix}-timepoint`}
            value={draft.timepoint}
            onChange={(e) =>
              setDraft({
                ...draft,
                timepoint: e.target.value as SerologyTimepoint,
              })
            }
            className="mh-input mt-1"
          >
            {SEROLOGY_TIMEPOINTS.map((tp) => (
              <option key={tp} value={tp}>
                {SEROLOGY_TIMEPOINT_LABELS[tp]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-testDate`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.testDateLabel}
          </label>
          <input
            id={`${idPrefix}-testDate`}
            type="date"
            required
            value={draft.testDate}
            onChange={(e) => setDraft({ ...draft, testDate: e.target.value })}
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-hiv`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.hivResultLabel}
          </label>
          <select
            id={`${idPrefix}-hiv`}
            value={draft.hivResult}
            onChange={(e) =>
              setDraft({
                ...draft,
                hivResult: e.target.value as SerologyResultOption | "",
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {SEROLOGY_RESULT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {SEROLOGY_RESULT_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-syphilis`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.syphilisResultLabel}
          </label>
          <select
            id={`${idPrefix}-syphilis`}
            value={draft.syphilisResult}
            onChange={(e) =>
              setDraft({
                ...draft,
                syphilisResult: e.target.value as SerologyResultOption | "",
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {SEROLOGY_RESULT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {SEROLOGY_RESULT_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-hepb`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.hepatitisBResultLabel}
          </label>
          <select
            id={`${idPrefix}-hepb`}
            value={draft.hepatitisBResult}
            onChange={(e) =>
              setDraft({
                ...draft,
                hepatitisBResult: e.target.value as SerologyResultOption | "",
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {SEROLOGY_RESULT_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {SEROLOGY_RESULT_LABELS[opt]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-prep`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.prepEligibilityLabel}
          </label>
          <select
            id={`${idPrefix}-prep`}
            value={draft.prepEligibilityAssessed}
            onChange={(e) =>
              setDraft({
                ...draft,
                prepEligibilityAssessed: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-posDate`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.dateTestedPositiveLabel}
          </label>
          <input
            id={`${idPrefix}-posDate`}
            type="date"
            value={draft.dateTestedPositive}
            onChange={(e) =>
              setDraft({ ...draft, dateTestedPositive: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-artDate`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.dateArtInitiatedLabel}
          </label>
          <input
            id={`${idPrefix}-artDate`}
            type="date"
            value={draft.dateArtInitiated}
            onChange={(e) =>
              setDraft({ ...draft, dateArtInitiated: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-artRegimen`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.artRegimenLabel}
          </label>
          <input
            id={`${idPrefix}-artRegimen`}
            type="text"
            value={draft.artRegimen}
            onChange={(e) => setDraft({ ...draft, artRegimen: e.target.value })}
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-vlStage`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.viralLoadStageLabel}
          </label>
          <select
            id={`${idPrefix}-vlStage`}
            value={draft.viralLoadStage}
            onChange={(e) =>
              setDraft({
                ...draft,
                viralLoadStage: e.target.value as ViralLoadStage | "",
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            {VIRAL_LOAD_STAGES.map((st) => (
              <option key={st} value={st}>
                {VIRAL_LOAD_STAGE_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-vlDate`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.viralLoadDateLabel}
          </label>
          <input
            id={`${idPrefix}-vlDate`}
            type="date"
            value={draft.viralLoadDate}
            onChange={(e) =>
              setDraft({ ...draft, viralLoadDate: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-vlResult`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.viralLoadResultLabel}
          </label>
          <input
            id={`${idPrefix}-vlResult`}
            type="text"
            value={draft.viralLoadResult}
            onChange={(e) =>
              setDraft({ ...draft, viralLoadResult: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-infFeed`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.infantFeedingLabel}
          </label>
          <select
            id={`${idPrefix}-infFeed`}
            value={draft.infantFeedingCounselled}
            onChange={(e) =>
              setDraft({
                ...draft,
                infantFeedingCounselled: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-exclBf`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.exclusiveBfLabel}
          </label>
          <select
            id={`${idPrefix}-exclBf`}
            value={draft.exclusiveBfCounselled}
            onChange={(e) =>
              setDraft({
                ...draft,
                exclusiveBfCounselled: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-earlyInit`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.earlyInitiationLabel}
          </label>
          <select
            id={`${idPrefix}-earlyInit`}
            value={draft.earlyInitiationCounselled}
            onChange={(e) =>
              setDraft({
                ...draft,
                earlyInitiationCounselled: e.target.value as TriState,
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

  function renderIpvFields(
    idPrefix: string,
    draft: IpvDraft,
    setDraft: (next: IpvDraft) => void,
  ) {
    return (
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`${idPrefix}-context`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.encounterContextLabel}
          </label>
          <select
            id={`${idPrefix}-context`}
            value={draft.encounterContext}
            onChange={(e) =>
              setDraft({
                ...draft,
                encounterContext: e.target.value as IpvEncounterContext,
              })
            }
            className="mh-input mt-1"
          >
            {IPV_ENCOUNTER_CONTEXTS.map((ctx) => (
              <option key={ctx} value={ctx}>
                {IPV_ENCOUNTER_CONTEXT_LABELS[ctx]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-date`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.assessmentDateLabel}
          </label>
          <input
            id={`${idPrefix}-date`}
            type="date"
            required
            value={draft.assessmentDate}
            onChange={(e) =>
              setDraft({ ...draft, assessmentDate: e.target.value })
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
            htmlFor={`${idPrefix}-screeningDone`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.screeningDoneLabel}
          </label>
          <select
            id={`${idPrefix}-screeningDone`}
            value={draft.screeningDone ? "true" : "false"}
            onChange={(e) =>
              setDraft({ ...draft, screeningDone: e.target.value === "true" })
            }
            className="mh-input mt-1"
          >
            <option value="true">{en.clinicClinical.yesOption}</option>
            <option value="false">{en.clinicClinical.noOption}</option>
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-disclosure`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.disclosureStatusLabel}
          </label>
          <select
            id={`${idPrefix}-disclosure`}
            value={draft.disclosureStatus}
            onChange={(e) =>
              setDraft({
                ...draft,
                disclosureStatus: e.target.value as IpvDisclosureStatus,
              })
            }
            className="mh-input mt-1"
          >
            {IPV_DISCLOSURE_STATUSES.map((st) => (
              <option key={st} value={st}>
                {IPV_DISCLOSURE_STATUS_LABELS[st]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-safetyPlan`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.safetyPlanLabel}
          </label>
          <select
            id={`${idPrefix}-safetyPlan`}
            value={draft.safetyPlanDiscussed}
            onChange={(e) =>
              setDraft({
                ...draft,
                safetyPlanDiscussed: e.target.value as TriState,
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
            htmlFor={`${idPrefix}-referralOffered`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.referralOfferedLabel}
          </label>
          <select
            id={`${idPrefix}-referralOffered`}
            value={draft.referralOffered}
            onChange={(e) =>
              setDraft({
                ...draft,
                referralOffered: e.target.value as TriState,
              })
            }
            className="mh-input mt-1"
          >
            <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
            <option value="true">{en.clinicClinical.yesOption}</option>
            <option value="false">{en.clinicClinical.noOption}</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label
            htmlFor={`${idPrefix}-referralDetails`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.referralDetailsLabel}
          </label>
          <input
            id={`${idPrefix}-referralDetails`}
            type="text"
            value={draft.referralDetails}
            onChange={(e) =>
              setDraft({ ...draft, referralDetails: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
        <div className="sm:col-span-3">
          <label
            htmlFor={`${idPrefix}-clinicianNotes`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {copy.clinicianNotesLabel}
          </label>
          <textarea
            id={`${idPrefix}-clinicianNotes`}
            rows={2}
            value={draft.clinicianNotes}
            onChange={(e) =>
              setDraft({ ...draft, clinicianNotes: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
      </div>
    );
  }

  const currentSerology = serologyItems.filter((s) => s.isCurrent);
  const historySerology = serologyItems.filter((s) => !s.isCurrent);
  const currentIpv = ipvItems.filter((v) => v.isCurrent);
  const historyIpv = ipvItems.filter((v) => !v.isCurrent);

  return (
    <section
      aria-labelledby="restricted-pregnancy-heading"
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
              id="restricted-pregnancy-heading"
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
        <div className="mt-4 space-y-6">
          <div className="rounded-xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] px-3.5 py-2.5 text-xs text-[var(--brand-plum)]">
            {copy.auditedNotice}
          </div>

          {/* 1. Triple Serology & Maternal HIV / VL */}
          <div className="space-y-3 rounded-2xl border border-[#230A49]/10 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[var(--brand-plum)]">
                {copy.serologyHeading}
              </h3>
              {!showAddSerology ? (
                <button
                  type="button"
                  onClick={() => {
                    setAddSerologyDraft(createEmptySerologyDraft());
                    setShowAddSerology(true);
                    setLocalError(null);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.serologyAddButton}</span>
                </button>
              ) : null}
            </div>

            {showAddSerology ? (
              <form
                onSubmit={handleAddSerology}
                noValidate
                className="space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
              >
                {renderSerologyFields(
                  "serology-add",
                  addSerologyDraft,
                  setAddSerologyDraft,
                )}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={savingSerology}
                    className="mh-btn-primary text-xs"
                  >
                    {savingSerology
                      ? copy.serologySavingButton
                      : copy.serologySaveButton}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddSerology(false)}
                    className="mh-btn-secondary text-xs"
                  >
                    {en.clinicClinical.cancelButton}
                  </button>
                </div>
              </form>
            ) : null}

            {currentSerology.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                {copy.serologyEmpty}
              </p>
            ) : (
              <div className="space-y-3">
                {currentSerology.map((item) => {
                  const isCorrecting = correctingSerologyId === item.entryId;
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
                      className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/35 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--brand-plum)]">
                            {SEROLOGY_TIMEPOINT_LABELS[item.timepoint]}
                          </span>
                          <span className="rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.currentBadge}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                          {item.testDate}
                        </span>
                      </div>

                      <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.hivResultLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.hivResult
                              ? SEROLOGY_RESULT_LABELS[item.hivResult]
                              : nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.syphilisResultLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.syphilisResult
                              ? SEROLOGY_RESULT_LABELS[item.syphilisResult]
                              : nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.hepatitisBResultLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.hepatitisBResult
                              ? SEROLOGY_RESULT_LABELS[item.hepatitisBResult]
                              : nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.artRegimenLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.artRegimen ?? nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.viralLoadStageLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.viralLoadStage
                              ? VIRAL_LOAD_STAGE_LABELS[item.viralLoadStage]
                              : nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.viralLoadResultLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.viralLoadResult
                              ? `${item.viralLoadResult}${item.viralLoadDate ? ` (${item.viralLoadDate})` : ""}`
                              : nr}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.prepEligibilityLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {formatYesNo(item.prepEligibilityAssessed, nr)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.infantFeedingLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {formatYesNo(item.infantFeedingCounselled, nr)}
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

                      <div className="mt-2.5">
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
                                setCorrectingSerologyId(item.entryId);
                                setLinkedRequestId(null);
                                setCorrSerologyDraft(
                                  serologyDraftFromItem(item),
                                );
                                setCorrSerologyReason("");
                              }}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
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
                          onSubmit={handleCorrectSerology}
                          noValidate
                          className="mt-3 space-y-3 rounded-xl border border-[#5B21B6]/20 bg-white p-3.5"
                        >
                          {renderSerologyFields(
                            `serology-corr-${item.entryId}`,
                            corrSerologyDraft,
                            setCorrSerologyDraft,
                          )}
                          <div>
                            <label
                              htmlFor={`serology-reason-${item.entryId}`}
                              className="block text-xs font-semibold text-[var(--brand-plum)]"
                            >
                              {en.clinicClinical.correctionReasonLabel}
                            </label>
                            <input
                              id={`serology-reason-${item.entryId}`}
                              type="text"
                              required
                              value={corrSerologyReason}
                              onChange={(e) =>
                                setCorrSerologyReason(e.target.value)
                              }
                              className="mh-input mt-1"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={corrSerologySaving}
                              className="mh-btn-primary text-xs"
                            >
                              {corrSerologySaving
                                ? copy.serologySavingButton
                                : en.clinicClinical.saveCorrectionButton}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectingSerologyId(null);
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

            {historySerology.length > 0 ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowSerologyHistory((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:underline"
                >
                  {showSerologyHistory ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {showSerologyHistory
                      ? en.pregnancy.detail.hideHistory
                      : `${en.pregnancy.detail.showHistory} (${historySerology.length})`}
                  </span>
                </button>
                {showSerologyHistory ? (
                  <div className="mt-2 space-y-2">
                    {historySerology.map((item) => (
                      <div
                        key={item.entryId}
                        className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-cream)] p-3 text-xs opacity-80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--brand-plum)]">
                            {SEROLOGY_TIMEPOINT_LABELS[item.timepoint]} —{" "}
                            {item.testDate}
                          </span>
                          <span className="rounded-full bg-[var(--surface-lavender)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.supersededBadge}
                          </span>
                        </div>
                        <p className="mt-1 text-[var(--text-muted)]">
                          HIV:{" "}
                          {item.hivResult
                            ? SEROLOGY_RESULT_LABELS[item.hivResult]
                            : nr}{" "}
                          · Syphilis:{" "}
                          {item.syphilisResult
                            ? SEROLOGY_RESULT_LABELS[item.syphilisResult]
                            : nr}{" "}
                          · Hep B:{" "}
                          {item.hepatitisBResult
                            ? SEROLOGY_RESULT_LABELS[item.hepatitisBResult]
                            : nr}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* 2. Confidential IPV Assessment */}
          <div className="space-y-3 rounded-2xl border border-amber-300/60 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-amber-700"
                  aria-hidden="true"
                />
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {copy.ipvHeading}
                </h3>
              </div>
              {!showAddIpv ? (
                <button
                  type="button"
                  onClick={() => {
                    setAddIpvDraft(createEmptyIpvDraft());
                    setShowAddIpv(true);
                    setLocalError(null);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copy.ipvAddButton}</span>
                </button>
              ) : null}
            </div>

            <div
              role="note"
              className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-semibold text-amber-950"
            >
              {copy.ipvClinicianOnlyBanner}
            </div>

            {showAddIpv ? (
              <form
                onSubmit={handleAddIpv}
                noValidate
                className="space-y-4 rounded-2xl border border-amber-300/60 bg-[var(--surface-lilac)] p-4"
              >
                {renderIpvFields("ipv-add", addIpvDraft, setAddIpvDraft)}
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="submit"
                    disabled={savingIpv}
                    className="mh-btn-primary text-xs"
                  >
                    {savingIpv ? copy.ipvSavingButton : copy.ipvSaveButton}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddIpv(false)}
                    className="mh-btn-secondary text-xs"
                  >
                    {en.clinicClinical.cancelButton}
                  </button>
                </div>
              </form>
            ) : null}

            {currentIpv.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">
                {copy.ipvEmpty}
              </p>
            ) : (
              <div className="space-y-3">
                {currentIpv.map((item) => {
                  const isCorrecting = correctingIpvId === item.entryId;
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
                      className="rounded-xl border border-amber-200 bg-amber-50/40 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--brand-plum)]">
                            {
                              IPV_ENCOUNTER_CONTEXT_LABELS[
                                item.encounterContext
                              ]
                            }
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-950">
                            {IPV_DISCLOSURE_STATUS_LABELS[item.disclosureStatus]}
                          </span>
                          <span className="rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.currentBadge}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                          {item.assessmentDate}
                        </span>
                      </div>

                      <dl className="mt-2.5 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.screeningDoneLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {item.screeningDone
                              ? en.clinicClinical.yesOption
                              : en.clinicClinical.noOption}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.safetyPlanLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {formatYesNo(item.safetyPlanDiscussed, nr)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {copy.referralOfferedLabel}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {formatYesNo(item.referralOffered, nr)}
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
                      </dl>

                      {item.referralDetails ? (
                        <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {copy.referralDetailsLabel}:
                          </strong>{" "}
                          {item.referralDetails}
                        </p>
                      ) : null}

                      {item.clinicianNotes ? (
                        <p className="mt-1.5 text-xs text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {copy.clinicianNotesLabel}:
                          </strong>{" "}
                          {item.clinicianNotes}
                        </p>
                      ) : null}

                      <div className="mt-2.5">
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
                                setCorrectingIpvId(item.entryId);
                                setCorrIpvDraft(ipvDraftFromItem(item));
                                setCorrIpvReason("");
                              }}
                              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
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
                          onSubmit={handleCorrectIpv}
                          noValidate
                          className="mt-3 space-y-3 rounded-xl border border-[#5B21B6]/20 bg-white p-3.5"
                        >
                          {renderIpvFields(
                            `ipv-corr-${item.entryId}`,
                            corrIpvDraft,
                            setCorrIpvDraft,
                          )}
                          <div>
                            <label
                              htmlFor={`ipv-reason-${item.entryId}`}
                              className="block text-xs font-semibold text-[var(--brand-plum)]"
                            >
                              {en.clinicClinical.correctionReasonLabel}
                            </label>
                            <input
                              id={`ipv-reason-${item.entryId}`}
                              type="text"
                              required
                              value={corrIpvReason}
                              onChange={(e) => setCorrIpvReason(e.target.value)}
                              className="mh-input mt-1"
                            />
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="submit"
                              disabled={corrIpvSaving}
                              className="mh-btn-primary text-xs"
                            >
                              {corrIpvSaving
                                ? copy.ipvSavingButton
                                : en.clinicClinical.saveCorrectionButton}
                            </button>
                            <button
                              type="button"
                              onClick={() => setCorrectingIpvId(null)}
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

            {historyIpv.length > 0 ? (
              <div>
                <button
                  type="button"
                  onClick={() => setShowIpvHistory((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:underline"
                >
                  {showIpvHistory ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {showIpvHistory
                      ? en.pregnancy.detail.hideHistory
                      : `${en.pregnancy.detail.showHistory} (${historyIpv.length})`}
                  </span>
                </button>
                {showIpvHistory ? (
                  <div className="mt-2 space-y-2">
                    {historyIpv.map((item) => (
                      <div
                        key={item.entryId}
                        className="rounded-xl border border-amber-200 bg-[var(--surface-cream)] p-3 text-xs opacity-80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-[var(--brand-plum)]">
                            {
                              IPV_ENCOUNTER_CONTEXT_LABELS[
                                item.encounterContext
                              ]
                            }{" "}
                            — {item.assessmentDate}
                          </span>
                          <span className="rounded-full bg-[var(--surface-lavender)] px-2 py-0.5 text-[10px] font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.supersededBadge}
                          </span>
                        </div>
                        <p className="mt-1 text-[var(--text-muted)]">
                          {IPV_DISCLOSURE_STATUS_LABELS[item.disclosureStatus]}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}
