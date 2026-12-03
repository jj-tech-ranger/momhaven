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
  BABY_DELIVERY_DRUG_LABELS,
  BABY_DELIVERY_DRUGS,
  type BabyDeliveryDrugCode,
  CERVICAL_SCREENING_METHOD_LABELS,
  CERVICAL_SCREENING_METHODS,
  type CervicalScreeningMethod,
  computePhq2Score,
  DELIVERY_CADRE_LABELS,
  DELIVERY_CADRES,
  DELIVERY_COMPLICATION_LABELS,
  DELIVERY_COMPLICATIONS,
  DELIVERY_MODE_LABELS,
  DELIVERY_MODES,
  DELIVERY_PLACE_LABELS,
  DELIVERY_PLACES,
  DELIVERY_TERM_STATUS_LABELS,
  DELIVERY_TERM_STATUSES,
  type DeliveryCadre,
  type DeliveryComplicationCode,
  type DeliveryMode,
  type DeliveryPlace,
  type DeliveryTermStatus,
  FISTULA_RESULT_LABELS,
  FISTULA_RESULTS,
  type FistulaResult,
  MOTHER_DELIVERY_DRUG_LABELS,
  MOTHER_DELIVERY_DRUGS,
  type MotherDeliveryDrugCode,
  POSTNATAL_VISIT_TIMING_LABELS,
  POSTNATAL_VISIT_TIMINGS,
  type PostnatalVisitTiming,
  type SerializedDeliveryRecord,
  type SerializedMaternalPostnatalVisit,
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

// ---- Delivery Record Draft ----

interface DeliveryDraft {
  deliveryDate: string;
  deliveryTime: string;
  gestationWeeks: string;
  termStatus: DeliveryTermStatus | "";
  placeOfChildbirth: DeliveryPlace;
  modeOfBirth: DeliveryMode;
  maternalCondition: string;
  bpSystolic: string;
  bpDiastolic: string;
  pulseBpm: string;
  temperatureC: string;
  complications: DeliveryComplicationCode[];
  motherDrugsAdministered: MotherDeliveryDrugCode[];
  motherOtherDrugs: string;
  postpartumFpGiven: TriState;
  conductedByCadre: DeliveryCadre | "";
  skinToSkinImmediate: TriState;
  breastfeedingWithin1Hr: TriState;
  apgar1Min: string;
  apgar5Min: string;
  apgar10Min: string;
  resuscitationDone: TriState;
  babyDrugsAdministered: BabyDeliveryDrugCode[];
  birthLengthCm: string;
  headCircumferenceCm: string;
  delayedBathing24Hr: TriState;
  notes: string;
}

function createEmptyDeliveryDraft(): DeliveryDraft {
  return {
    deliveryDate: "",
    deliveryTime: "",
    gestationWeeks: "",
    termStatus: "",
    placeOfChildbirth: "HEALTH_FACILITY",
    modeOfBirth: "SVD",
    maternalCondition: "",
    bpSystolic: "",
    bpDiastolic: "",
    pulseBpm: "",
    temperatureC: "",
    complications: [],
    motherDrugsAdministered: [],
    motherOtherDrugs: "",
    postpartumFpGiven: "",
    conductedByCadre: "",
    skinToSkinImmediate: "",
    breastfeedingWithin1Hr: "",
    apgar1Min: "",
    apgar5Min: "",
    apgar10Min: "",
    resuscitationDone: "",
    babyDrugsAdministered: [],
    birthLengthCm: "",
    headCircumferenceCm: "",
    delayedBathing24Hr: "",
    notes: "",
  };
}

function deliveryDraftFromItem(item: SerializedDeliveryRecord): DeliveryDraft {
  return {
    deliveryDate: item.deliveryDate,
    deliveryTime: item.deliveryTime ?? "",
    gestationWeeks:
      item.gestationWeeks !== null ? String(item.gestationWeeks) : "",
    termStatus: item.termStatus ?? "",
    placeOfChildbirth: item.placeOfChildbirth,
    modeOfBirth: item.modeOfBirth,
    maternalCondition: item.maternalCondition ?? "",
    bpSystolic: item.bpSystolic !== null ? String(item.bpSystolic) : "",
    bpDiastolic: item.bpDiastolic !== null ? String(item.bpDiastolic) : "",
    pulseBpm: item.pulseBpm !== null ? String(item.pulseBpm) : "",
    temperatureC: item.temperatureC !== null ? String(item.temperatureC) : "",
    complications: item.complications ? [...item.complications] : [],
    motherDrugsAdministered: item.motherDrugsAdministered
      ? [...item.motherDrugsAdministered]
      : [],
    motherOtherDrugs: item.motherOtherDrugs ?? "",
    postpartumFpGiven: boolToTri(item.postpartumFpGiven),
    conductedByCadre: item.conductedByCadre ?? "",
    skinToSkinImmediate: boolToTri(item.skinToSkinImmediate),
    breastfeedingWithin1Hr: boolToTri(item.breastfeedingWithin1Hr),
    apgar1Min: item.apgar1Min !== null ? String(item.apgar1Min) : "",
    apgar5Min: item.apgar5Min !== null ? String(item.apgar5Min) : "",
    apgar10Min: item.apgar10Min !== null ? String(item.apgar10Min) : "",
    resuscitationDone: boolToTri(item.resuscitationDone),
    babyDrugsAdministered: item.babyDrugsAdministered
      ? [...item.babyDrugsAdministered]
      : [],
    birthLengthCm:
      item.birthLengthCm !== null ? String(item.birthLengthCm) : "",
    headCircumferenceCm:
      item.headCircumferenceCm !== null ? String(item.headCircumferenceCm) : "",
    delayedBathing24Hr: boolToTri(item.delayedBathing24Hr),
    notes: item.notes ?? "",
  };
}

function serializeDeliveryDraft(draft: DeliveryDraft) {
  return {
    deliveryDate: draft.deliveryDate.trim(),
    deliveryTime: draft.deliveryTime.trim() || null,
    gestationWeeks: parseOptionalInt(draft.gestationWeeks),
    termStatus: draft.termStatus || null,
    placeOfChildbirth: draft.placeOfChildbirth,
    modeOfBirth: draft.modeOfBirth,
    maternalCondition: draft.maternalCondition.trim() || null,
    bpSystolic: parseOptionalInt(draft.bpSystolic),
    bpDiastolic: parseOptionalInt(draft.bpDiastolic),
    pulseBpm: parseOptionalInt(draft.pulseBpm),
    temperatureC: parseOptionalFloat(draft.temperatureC),
    complications: draft.complications.length > 0 ? draft.complications : null,
    motherDrugsAdministered:
      draft.motherDrugsAdministered.length > 0
        ? draft.motherDrugsAdministered
        : null,
    motherOtherDrugs: draft.motherOtherDrugs.trim() || null,
    postpartumFpGiven: triToBool(draft.postpartumFpGiven),
    conductedByCadre: draft.conductedByCadre || null,
    skinToSkinImmediate: triToBool(draft.skinToSkinImmediate),
    breastfeedingWithin1Hr: triToBool(draft.breastfeedingWithin1Hr),
    apgar1Min: parseOptionalInt(draft.apgar1Min),
    apgar5Min: parseOptionalInt(draft.apgar5Min),
    apgar10Min: parseOptionalInt(draft.apgar10Min),
    resuscitationDone: triToBool(draft.resuscitationDone),
    babyDrugsAdministered:
      draft.babyDrugsAdministered.length > 0
        ? draft.babyDrugsAdministered
        : null,
    birthLengthCm: parseOptionalFloat(draft.birthLengthCm),
    headCircumferenceCm: parseOptionalFloat(draft.headCircumferenceCm),
    delayedBathing24Hr: triToBool(draft.delayedBathing24Hr),
    notes: draft.notes.trim() || null,
  };
}

// ---- Maternal PNC Draft ----

interface MaternalPncDraft {
  visitTiming: PostnatalVisitTiming;
  visitDate: string;
  nextVisitDate: string;
  bpSystolic: string;
  bpDiastolic: string;
  temperatureC: string;
  pulseBpm: string;
  respiratoryRate: string;
  haemoglobinGdl: string;
  generalCondition: string;
  breastExam: string;
  csWoundStatus: string;
  sutureLineStatus: string;
  uterineInvolution: string;
  pelvicExam: string;
  episiotomyOrTear: string;
  lochiaNotes: string;
  fistulaScreened: TriState;
  fistulaResult: FistulaResult | "";
  fpCounselled: TriState;
  fpMethod: string;
  cervicalCancerScreened: TriState;
  cervicalScreeningMethod: CervicalScreeningMethod | "";
  cervicalScreeningResult: string;
  breastCancerExamResult: string;
  groupPncEnrolled: TriState;
  phq2Q1: string;
  phq2Q2: string;
  clinicalNotes: string;
}

function createEmptyPncDraft(): MaternalPncDraft {
  return {
    visitTiming: "WITHIN_48_HOURS",
    visitDate: "",
    nextVisitDate: "",
    bpSystolic: "",
    bpDiastolic: "",
    temperatureC: "",
    pulseBpm: "",
    respiratoryRate: "",
    haemoglobinGdl: "",
    generalCondition: "",
    breastExam: "",
    csWoundStatus: "",
    sutureLineStatus: "",
    uterineInvolution: "",
    pelvicExam: "",
    episiotomyOrTear: "",
    lochiaNotes: "",
    fistulaScreened: "",
    fistulaResult: "",
    fpCounselled: "",
    fpMethod: "",
    cervicalCancerScreened: "",
    cervicalScreeningMethod: "",
    cervicalScreeningResult: "",
    breastCancerExamResult: "",
    groupPncEnrolled: "",
    phq2Q1: "",
    phq2Q2: "",
    clinicalNotes: "",
  };
}

function pncDraftFromItem(
  item: SerializedMaternalPostnatalVisit,
): MaternalPncDraft {
  return {
    visitTiming: item.visitTiming,
    visitDate: item.visitDate,
    nextVisitDate: item.nextVisitDate ?? "",
    bpSystolic: item.bpSystolic !== null ? String(item.bpSystolic) : "",
    bpDiastolic: item.bpDiastolic !== null ? String(item.bpDiastolic) : "",
    temperatureC: item.temperatureC !== null ? String(item.temperatureC) : "",
    pulseBpm: item.pulseBpm !== null ? String(item.pulseBpm) : "",
    respiratoryRate:
      item.respiratoryRate !== null ? String(item.respiratoryRate) : "",
    haemoglobinGdl:
      item.haemoglobinGdl !== null ? String(item.haemoglobinGdl) : "",
    generalCondition: item.generalCondition ?? "",
    breastExam: item.breastExam ?? "",
    csWoundStatus: item.csWoundStatus ?? "",
    sutureLineStatus: item.sutureLineStatus ?? "",
    uterineInvolution: item.uterineInvolution ?? "",
    pelvicExam: item.pelvicExam ?? "",
    episiotomyOrTear: item.episiotomyOrTear ?? "",
    lochiaNotes: item.lochiaNotes ?? "",
    fistulaScreened: boolToTri(item.fistulaScreened),
    fistulaResult: item.fistulaResult ?? "",
    fpCounselled: boolToTri(item.fpCounselled),
    fpMethod: item.fpMethod ?? "",
    cervicalCancerScreened: boolToTri(item.cervicalCancerScreened),
    cervicalScreeningMethod: item.cervicalScreeningMethod ?? "",
    cervicalScreeningResult: item.cervicalScreeningResult ?? "",
    breastCancerExamResult: item.breastCancerExamResult ?? "",
    groupPncEnrolled: boolToTri(item.groupPncEnrolled),
    phq2Q1: item.phq2Q1 !== null ? String(item.phq2Q1) : "",
    phq2Q2: item.phq2Q2 !== null ? String(item.phq2Q2) : "",
    clinicalNotes: item.clinicalNotes ?? "",
  };
}

function serializePncDraft(draft: MaternalPncDraft) {
  return {
    visitTiming: draft.visitTiming,
    visitDate: draft.visitDate.trim(),
    nextVisitDate: draft.nextVisitDate.trim() || null,
    bpSystolic: parseOptionalInt(draft.bpSystolic),
    bpDiastolic: parseOptionalInt(draft.bpDiastolic),
    temperatureC: parseOptionalFloat(draft.temperatureC),
    pulseBpm: parseOptionalInt(draft.pulseBpm),
    respiratoryRate: parseOptionalInt(draft.respiratoryRate),
    haemoglobinGdl: parseOptionalFloat(draft.haemoglobinGdl),
    generalCondition: draft.generalCondition.trim() || null,
    breastExam: draft.breastExam.trim() || null,
    csWoundStatus: draft.csWoundStatus.trim() || null,
    sutureLineStatus: draft.sutureLineStatus.trim() || null,
    uterineInvolution: draft.uterineInvolution.trim() || null,
    pelvicExam: draft.pelvicExam.trim() || null,
    episiotomyOrTear: draft.episiotomyOrTear.trim() || null,
    lochiaNotes: draft.lochiaNotes.trim() || null,
    fistulaScreened: triToBool(draft.fistulaScreened),
    fistulaResult: draft.fistulaResult || null,
    fpCounselled: triToBool(draft.fpCounselled),
    fpMethod: draft.fpMethod.trim() || null,
    cervicalCancerScreened: triToBool(draft.cervicalCancerScreened),
    cervicalScreeningMethod: draft.cervicalScreeningMethod || null,
    cervicalScreeningResult: draft.cervicalScreeningResult.trim() || null,
    breastCancerExamResult: draft.breastCancerExamResult.trim() || null,
    groupPncEnrolled: triToBool(draft.groupPncEnrolled),
    phq2Q1: parseOptionalInt(draft.phq2Q1),
    phq2Q2: parseOptionalInt(draft.phq2Q2),
    clinicalNotes: draft.clinicalNotes.trim() || null,
  };
}

interface ApiErrorShape {
  error?: { message?: string };
}

interface DeliveryAndPostnatalSectionProps {
  mode: "clinic" | "mother";
  pregnancyId: string;
  deliveryRecords: ReadonlyArray<SerializedDeliveryRecord>;
  maternalPostnatalVisits: ReadonlyArray<SerializedMaternalPostnatalVisit>;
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

export function DeliveryAndPostnatalSection({
  mode,
  pregnancyId,
  deliveryRecords,
  maternalPostnatalVisits,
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
}: DeliveryAndPostnatalSectionProps) {
  const delCopy = en.clinicClinical.delivery;
  const pncCopy = en.clinicClinical.maternalPnc;
  const nr = en.clinicClinical.notRecorded;

  // Delivery state
  const [showAddDel, setShowAddDel] = useState(false);
  const [addDelDraft, setAddDelDraft] = useState<DeliveryDraft>(
    createEmptyDeliveryDraft,
  );
  const [savingDel, setSavingDel] = useState(false);
  const [showDelHistory, setShowDelHistory] = useState(false);
  const [correctingDelId, setCorrectingDelId] = useState<string | null>(null);
  const [corrDelDraft, setCorrDelDraft] = useState<DeliveryDraft>(
    createEmptyDeliveryDraft,
  );
  const [corrDelReason, setCorrDelReason] = useState("");
  const [corrDelSaving, setCorrDelSaving] = useState(false);

  // Maternal PNC state
  const [showAddPnc, setShowAddPnc] = useState(false);
  const [addPncDraft, setAddPncDraft] =
    useState<MaternalPncDraft>(createEmptyPncDraft);
  const [savingPnc, setSavingPnc] = useState(false);
  const [showPncHistory, setShowPncHistory] = useState(false);
  const [correctingPncId, setCorrectingPncId] = useState<string | null>(null);
  const [corrPncDraft, setCorrPncDraft] =
    useState<MaternalPncDraft>(createEmptyPncDraft);
  const [corrPncReason, setCorrPncReason] = useState("");
  const [corrPncSaving, setCorrPncSaving] = useState(false);

  const [syncedActiveEntryId, setSyncedActiveEntryId] = useState<string | null>(
    null,
  );
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);

  if (
    mode === "clinic" &&
    canWrite &&
    activeCorrectEntryId &&
    activeCorrectEntryId !== syncedActiveEntryId
  ) {
    const matchDel = deliveryRecords.find(
      (d) => d.entryId === activeCorrectEntryId,
    );
    const matchPnc = maternalPostnatalVisits.find(
      (v) => v.entryId === activeCorrectEntryId,
    );
    if (matchDel) {
      setSyncedActiveEntryId(activeCorrectEntryId);
      setCorrectingDelId(matchDel.entryId);
      setCorrectingPncId(null);
      setLinkedRequestId(activeRequestId ?? null);
      setCorrDelDraft(deliveryDraftFromItem(matchDel));
      setCorrDelReason("");
    } else if (matchPnc) {
      setSyncedActiveEntryId(activeCorrectEntryId);
      setCorrectingPncId(matchPnc.entryId);
      setCorrectingDelId(null);
      setLinkedRequestId(activeRequestId ?? null);
      setCorrPncDraft(pncDraftFromItem(matchPnc));
      setCorrPncReason("");
    }
  }

  function canCorrect(item: {
    entryId: string;
    isCurrent: boolean;
    origin: string;
    creatingClinicId: string | null;
  }): boolean {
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

  function canVerify(item: {
    entryId: string;
    isCurrent: boolean;
    origin: string;
    creatingClinicId: string | null;
    verificationStatus: string;
  }): boolean {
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

  async function handleAddDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingDel) return;
    setSavingDel(true);
    onError?.(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "DELIVERY_RECORD",
          pregnancyId,
          ...serializeDeliveryDraft(addDelDraft),
        }),
      });
      if (response.ok) {
        setShowAddDel(false);
        setAddDelDraft(createEmptyDeliveryDraft());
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
      setSavingDel(false);
    }
  }

  async function handleCorrectDelivery(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingDelId || corrDelSaving) return;
    setCorrDelSaving(true);
    onError?.(null);

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingDelId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrDelReason.trim(),
            correctionRequestId: linkedRequestId,
            payload: serializeDeliveryDraft(corrDelDraft),
          }),
        },
      );
      if (response.ok) {
        setCorrectingDelId(null);
        setSyncedActiveEntryId(null);
        setLinkedRequestId(null);
        setCorrDelReason("");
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
      setCorrDelSaving(false);
    }
  }

  async function handleAddPnc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingPnc) return;
    setSavingPnc(true);
    onError?.(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "MATERNAL_POSTNATAL_VISIT",
          pregnancyId,
          ...serializePncDraft(addPncDraft),
        }),
      });
      if (response.ok) {
        setShowAddPnc(false);
        setAddPncDraft(createEmptyPncDraft());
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
      setSavingPnc(false);
    }
  }

  async function handleCorrectPnc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingPncId || corrPncSaving) return;
    setCorrPncSaving(true);
    onError?.(null);

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingPncId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrPncReason.trim(),
            correctionRequestId: linkedRequestId,
            payload: serializePncDraft(corrPncDraft),
          }),
        },
      );
      if (response.ok) {
        setCorrectingPncId(null);
        setSyncedActiveEntryId(null);
        setLinkedRequestId(null);
        setCorrPncReason("");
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
      setCorrPncSaving(false);
    }
  }

  function renderDeliveryFields(
    idPrefix: string,
    draft: DeliveryDraft,
    setDraft: (next: DeliveryDraft) => void,
  ) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-date`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.deliveryDateLabel}
            </label>
            <input
              id={`${idPrefix}-date`}
              type="date"
              required
              value={draft.deliveryDate}
              onChange={(e) =>
                setDraft({ ...draft, deliveryDate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-time`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.deliveryTimeLabel}
            </label>
            <input
              id={`${idPrefix}-time`}
              type="time"
              value={draft.deliveryTime}
              onChange={(e) =>
                setDraft({ ...draft, deliveryTime: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-gest`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.gestationWeeksLabel}
            </label>
            <input
              id={`${idPrefix}-gest`}
              type="number"
              min={20}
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
              htmlFor={`${idPrefix}-term`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.termStatusLabel}
            </label>
            <select
              id={`${idPrefix}-term`}
              value={draft.termStatus}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  termStatus: e.target.value as DeliveryTermStatus | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {DELIVERY_TERM_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {DELIVERY_TERM_STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-place`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.placeLabel}
            </label>
            <select
              id={`${idPrefix}-place`}
              value={draft.placeOfChildbirth}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  placeOfChildbirth: e.target.value as DeliveryPlace,
                })
              }
              className="mh-input mt-1"
            >
              {DELIVERY_PLACES.map((p) => (
                <option key={p} value={p}>
                  {DELIVERY_PLACE_LABELS[p]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-mode`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.modeLabel}
            </label>
            <select
              id={`${idPrefix}-mode`}
              value={draft.modeOfBirth}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  modeOfBirth: e.target.value as DeliveryMode,
                })
              }
              className="mh-input mt-1"
            >
              {DELIVERY_MODES.map((m) => (
                <option key={m} value={m}>
                  {DELIVERY_MODE_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cadre`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.conductedByLabel}
            </label>
            <select
              id={`${idPrefix}-cadre`}
              value={draft.conductedByCadre}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  conductedByCadre: e.target.value as DeliveryCadre | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {DELIVERY_CADRES.map((c) => (
                <option key={c} value={c}>
                  {DELIVERY_CADRE_LABELS[c]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-bpSys`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.bpSystolicLabel}
            </label>
            <input
              id={`${idPrefix}-bpSys`}
              type="number"
              min={40}
              max={300}
              value={draft.bpSystolic}
              onChange={(e) =>
                setDraft({ ...draft, bpSystolic: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-bpDia`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.bpDiastolicLabel}
            </label>
            <input
              id={`${idPrefix}-bpDia`}
              type="number"
              min={20}
              max={200}
              value={draft.bpDiastolic}
              onChange={(e) =>
                setDraft({ ...draft, bpDiastolic: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-pulse`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.pulseBpmLabel}
            </label>
            <input
              id={`${idPrefix}-pulse`}
              type="number"
              min={30}
              max={220}
              value={draft.pulseBpm}
              onChange={(e) => setDraft({ ...draft, pulseBpm: e.target.value })}
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-temp`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.temperatureCLabel}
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
              htmlFor={`${idPrefix}-ppfp`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.postpartumFpLabel}
            </label>
            <select
              id={`${idPrefix}-ppfp`}
              value={draft.postpartumFpGiven}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  postpartumFpGiven: e.target.value as TriState,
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
              htmlFor={`${idPrefix}-matCond`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {delCopy.maternalConditionLabel}
            </label>
            <input
              id={`${idPrefix}-matCond`}
              type="text"
              value={draft.maternalCondition}
              onChange={(e) =>
                setDraft({ ...draft, maternalCondition: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-[var(--brand-plum)]">
            {delCopy.complicationsLabel}
          </legend>
          <div className="flex flex-wrap gap-2">
            {DELIVERY_COMPLICATIONS.map((code) => {
              const checked = draft.complications.includes(code);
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
                        complications: toggleCode(draft.complications, code),
                      })
                    }
                  />
                  <span>{DELIVERY_COMPLICATION_LABELS[code]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-[var(--brand-plum)]">
            {delCopy.motherDrugsLabel}
          </legend>
          <div className="flex flex-wrap gap-2">
            {MOTHER_DELIVERY_DRUGS.map((code) => {
              const checked = draft.motherDrugsAdministered.includes(code);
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
                        motherDrugsAdministered: toggleCode(
                          draft.motherDrugsAdministered,
                          code,
                        ),
                      })
                    }
                  />
                  <span>{MOTHER_DELIVERY_DRUG_LABELS[code]}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <div>
          <p className="text-xs font-bold text-[var(--brand-plum)]">
            {delCopy.newbornSubheading}
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${idPrefix}-sts`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.skinToSkinLabel}
              </label>
              <select
                id={`${idPrefix}-sts`}
                value={draft.skinToSkinImmediate}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    skinToSkinImmediate: e.target.value as TriState,
                  })
                }
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="true">{en.clinicClinical.yesOption}</option>
                <option value="false">{en.clinicClinical.noOption}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-bf1h`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.bfWithin1HrLabel}
              </label>
              <select
                id={`${idPrefix}-bf1h`}
                value={draft.breastfeedingWithin1Hr}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    breastfeedingWithin1Hr: e.target.value as TriState,
                  })
                }
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="true">{en.clinicClinical.yesOption}</option>
                <option value="false">{en.clinicClinical.noOption}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-resus`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.resuscitationLabel}
              </label>
              <select
                id={`${idPrefix}-resus`}
                value={draft.resuscitationDone}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    resuscitationDone: e.target.value as TriState,
                  })
                }
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="true">{en.clinicClinical.yesOption}</option>
                <option value="false">{en.clinicClinical.noOption}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-apgar1`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.apgar1Label}
              </label>
              <input
                id={`${idPrefix}-apgar1`}
                type="number"
                min={0}
                max={10}
                value={draft.apgar1Min}
                onChange={(e) =>
                  setDraft({ ...draft, apgar1Min: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-apgar5`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.apgar5Label}
              </label>
              <input
                id={`${idPrefix}-apgar5`}
                type="number"
                min={0}
                max={10}
                value={draft.apgar5Min}
                onChange={(e) =>
                  setDraft({ ...draft, apgar5Min: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-apgar10`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.apgar10Label}
              </label>
              <input
                id={`${idPrefix}-apgar10`}
                type="number"
                min={0}
                max={10}
                value={draft.apgar10Min}
                onChange={(e) =>
                  setDraft({ ...draft, apgar10Min: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-blen`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.birthLengthLabel}
              </label>
              <input
                id={`${idPrefix}-blen`}
                type="number"
                step="0.1"
                min={1}
                max={80}
                value={draft.birthLengthCm}
                onChange={(e) =>
                  setDraft({ ...draft, birthLengthCm: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-hcirc`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.headCircLabel}
              </label>
              <input
                id={`${idPrefix}-hcirc`}
                type="number"
                step="0.1"
                min={1}
                max={60}
                value={draft.headCircumferenceCm}
                onChange={(e) =>
                  setDraft({ ...draft, headCircumferenceCm: e.target.value })
                }
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-bath`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {delCopy.delayedBathingLabel}
              </label>
              <select
                id={`${idPrefix}-bath`}
                value={draft.delayedBathing24Hr}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    delayedBathing24Hr: e.target.value as TriState,
                  })
                }
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="true">{en.clinicClinical.yesOption}</option>
                <option value="false">{en.clinicClinical.noOption}</option>
              </select>
            </div>
          </div>
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-xs font-semibold text-[var(--brand-plum)]">
            {delCopy.babyDrugsLabel}
          </legend>
          <div className="flex flex-wrap gap-2">
            {BABY_DELIVERY_DRUGS.map((code) => {
              const checked = draft.babyDrugsAdministered.includes(code);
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
                        babyDrugsAdministered: toggleCode(
                          draft.babyDrugsAdministered,
                          code,
                        ),
                      })
                    }
                  />
                  <span>{BABY_DELIVERY_DRUG_LABELS[code]}</span>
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
            {delCopy.notesLabel}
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

  function renderPncFields(
    idPrefix: string,
    draft: MaternalPncDraft,
    setDraft: (next: MaternalPncDraft) => void,
  ) {
    const q1 = parseOptionalInt(draft.phq2Q1);
    const q2 = parseOptionalInt(draft.phq2Q2);
    const previewPhq2 = computePhq2Score(q1, q2);

    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-timing`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.visitTimingLabel}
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
              {pncCopy.visitDateLabel}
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
              {pncCopy.nextVisitDateLabel}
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
              htmlFor={`${idPrefix}-bpSys`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.bpSystolicLabel}
            </label>
            <input
              id={`${idPrefix}-bpSys`}
              type="number"
              min={40}
              max={300}
              value={draft.bpSystolic}
              onChange={(e) =>
                setDraft({ ...draft, bpSystolic: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-bpDia`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.bpDiastolicLabel}
            </label>
            <input
              id={`${idPrefix}-bpDia`}
              type="number"
              min={20}
              max={200}
              value={draft.bpDiastolic}
              onChange={(e) =>
                setDraft({ ...draft, bpDiastolic: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-temp`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.temperatureCLabel}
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
              htmlFor={`${idPrefix}-pulse`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.pulseBpmLabel}
            </label>
            <input
              id={`${idPrefix}-pulse`}
              type="number"
              min={30}
              max={220}
              value={draft.pulseBpm}
              onChange={(e) => setDraft({ ...draft, pulseBpm: e.target.value })}
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-rr`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.respiratoryRateLabel}
            </label>
            <input
              id={`${idPrefix}-rr`}
              type="number"
              min={6}
              max={80}
              value={draft.respiratoryRate}
              onChange={(e) =>
                setDraft({ ...draft, respiratoryRate: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-hb`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.haemoglobinLabel}
            </label>
            <input
              id={`${idPrefix}-hb`}
              type="number"
              step="0.1"
              min={1}
              max={30}
              value={draft.haemoglobinGdl}
              onChange={(e) =>
                setDraft({ ...draft, haemoglobinGdl: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-gen`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.generalConditionLabel}
            </label>
            <input
              id={`${idPrefix}-gen`}
              type="text"
              value={draft.generalCondition}
              onChange={(e) =>
                setDraft({ ...draft, generalCondition: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-breast`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.breastExamLabel}
            </label>
            <input
              id={`${idPrefix}-breast`}
              type="text"
              value={draft.breastExam}
              onChange={(e) =>
                setDraft({ ...draft, breastExam: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-uterus`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.uterineInvolutionLabel}
            </label>
            <input
              id={`${idPrefix}-uterus`}
              type="text"
              value={draft.uterineInvolution}
              onChange={(e) =>
                setDraft({ ...draft, uterineInvolution: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cs`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.csWoundLabel}
            </label>
            <input
              id={`${idPrefix}-cs`}
              type="text"
              value={draft.csWoundStatus}
              onChange={(e) =>
                setDraft({ ...draft, csWoundStatus: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-lochia`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.lochiaLabel}
            </label>
            <input
              id={`${idPrefix}-lochia`}
              type="text"
              value={draft.lochiaNotes}
              onChange={(e) =>
                setDraft({ ...draft, lochiaNotes: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-fistula`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.fistulaResultLabel}
            </label>
            <select
              id={`${idPrefix}-fistula`}
              value={draft.fistulaResult}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  fistulaResult: e.target.value as FistulaResult | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {FISTULA_RESULTS.map((f) => (
                <option key={f} value={f}>
                  {FISTULA_RESULT_LABELS[f]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-fpC`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.fpCounselledLabel}
            </label>
            <select
              id={`${idPrefix}-fpC`}
              value={draft.fpCounselled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  fpCounselled: e.target.value as TriState,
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
              htmlFor={`${idPrefix}-fpM`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.fpMethodLabel}
            </label>
            <input
              id={`${idPrefix}-fpM`}
              type="text"
              value={draft.fpMethod}
              onChange={(e) => setDraft({ ...draft, fpMethod: e.target.value })}
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cervMethod`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.cervicalMethodLabel}
            </label>
            <select
              id={`${idPrefix}-cervMethod`}
              value={draft.cervicalScreeningMethod}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  cervicalScreeningMethod: e.target.value as
                    | CervicalScreeningMethod
                    | "",
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              {CERVICAL_SCREENING_METHODS.map((m) => (
                <option key={m} value={m}>
                  {CERVICAL_SCREENING_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-cervRes`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.cervicalResultLabel}
            </label>
            <input
              id={`${idPrefix}-cervRes`}
              type="text"
              value={draft.cervicalScreeningResult}
              onChange={(e) =>
                setDraft({ ...draft, cervicalScreeningResult: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-breastCa`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.breastCancerExamLabel}
            </label>
            <input
              id={`${idPrefix}-breastCa`}
              type="text"
              value={draft.breastCancerExamResult}
              onChange={(e) =>
                setDraft({ ...draft, breastCancerExamResult: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-gpnc`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {pncCopy.groupPncLabel}
            </label>
            <select
              id={`${idPrefix}-gpnc`}
              value={draft.groupPncEnrolled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  groupPncEnrolled: e.target.value as TriState,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{en.clinicClinical.ancFields.unsetOption}</option>
              <option value="true">{en.clinicClinical.yesOption}</option>
              <option value="false">{en.clinicClinical.noOption}</option>
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-[#230A49]/10 bg-white p-3">
          <p className="text-xs font-semibold text-[var(--brand-plum)]">
            {pncCopy.phq2Heading}
          </p>
          <div className="mt-2 grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`${idPrefix}-phq1`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {pncCopy.phq2Q1Label}
              </label>
              <select
                id={`${idPrefix}-phq1`}
                value={draft.phq2Q1}
                onChange={(e) => setDraft({ ...draft, phq2Q1: e.target.value })}
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="0">0</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`${idPrefix}-phq2`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {pncCopy.phq2Q2Label}
              </label>
              <select
                id={`${idPrefix}-phq2`}
                value={draft.phq2Q2}
                onChange={(e) => setDraft({ ...draft, phq2Q2: e.target.value })}
                className="mh-input mt-1"
              >
                <option value="">
                  {en.clinicClinical.ancFields.unsetOption}
                </option>
                <option value="0">0</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
              </select>
            </div>
            <div className="flex items-end">
              <p className="text-xs font-semibold text-[var(--brand-plum)]">
                {pncCopy.phq2ScoreLabel}:{" "}
                <span className="font-bold">
                  {previewPhq2 !== null ? `${previewPhq2} / 6` : nr}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {pncCopy.clinicalNotesLabel}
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

  const currentDeliveries = deliveryRecords.filter((d) => d.isCurrent);
  const historyDeliveries = deliveryRecords.filter((d) => !d.isCurrent);
  const currentPncs = maternalPostnatalVisits.filter((v) => v.isCurrent);
  const historyPncs = maternalPostnatalVisits.filter((v) => !v.isCurrent);

  return (
    <div className="space-y-6">
      {/* 1. Childbirth / Delivery Record */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {delCopy.heading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {delCopy.subtitle}
            </p>
          </div>
          {mode === "clinic" && canWrite && !showAddDel ? (
            <button
              type="button"
              onClick={() => {
                onError?.(null);
                setAddDelDraft(createEmptyDeliveryDraft());
                setShowAddDel(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{delCopy.addButton}</span>
            </button>
          ) : null}
        </div>

        {mode === "clinic" && canWrite && showAddDel ? (
          <form
            onSubmit={handleAddDelivery}
            noValidate
            className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            {renderDeliveryFields("del-add", addDelDraft, setAddDelDraft)}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={savingDel}
                className="mh-btn-primary text-xs"
              >
                {savingDel ? delCopy.savingButton : delCopy.saveButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddDel(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {currentDeliveries.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {mode === "clinic" ? delCopy.emptyClinic : delCopy.emptyMother}
          </p>
        ) : (
          <div className="mt-4 space-y-3.5">
            {currentDeliveries.map((item) => {
              const isCorrecting = correctingDelId === item.entryId;
              return (
                <article
                  key={item.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                        {DELIVERY_MODE_LABELS[item.modeOfBirth]}
                      </h3>
                      <span className="rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {DELIVERY_PLACE_LABELS[item.placeOfChildbirth]}
                      </span>
                      <span className="rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.currentBadge}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {item.deliveryDate}
                      {item.deliveryTime ? ` · ${item.deliveryTime}` : ""}
                    </span>
                  </div>

                  <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {delCopy.gestationWeeksLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.gestationWeeks !== null
                          ? `${item.gestationWeeks} wks`
                          : nr}
                        {item.termStatus
                          ? ` (${DELIVERY_TERM_STATUS_LABELS[item.termStatus]})`
                          : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {delCopy.conductedByLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.conductedByCadre
                          ? DELIVERY_CADRE_LABELS[item.conductedByCadre]
                          : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">APGAR</dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.apgar1Min !== null ||
                        item.apgar5Min !== null ||
                        item.apgar10Min !== null
                          ? `${item.apgar1Min ?? "–"} / ${item.apgar5Min ?? "–"} / ${item.apgar10Min ?? "–"}`
                          : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {delCopy.skinToSkinLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {formatYesNo(item.skinToSkinImmediate, nr)}
                      </dd>
                    </div>
                  </dl>

                  {item.complications && item.complications.length > 0 ? (
                    <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {delCopy.complicationsLabel}:
                      </strong>{" "}
                      {item.complications
                        .map((c) => DELIVERY_COMPLICATION_LABELS[c])
                        .join(", ")}
                    </p>
                  ) : null}

                  {item.motherDrugsAdministered &&
                  item.motherDrugsAdministered.length > 0 ? (
                    <p className="mt-1.5 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {delCopy.motherDrugsLabel}:
                      </strong>{" "}
                      {item.motherDrugsAdministered
                        .map((c) => MOTHER_DELIVERY_DRUG_LABELS[c])
                        .join(", ")}
                    </p>
                  ) : null}

                  {item.babyDrugsAdministered &&
                  item.babyDrugsAdministered.length > 0 ? (
                    <p className="mt-1.5 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {delCopy.babyDrugsLabel}:
                      </strong>{" "}
                      {item.babyDrugsAdministered
                        .map((c) => BABY_DELIVERY_DRUG_LABELS[c])
                        .join(", ")}
                    </p>
                  ) : null}

                  {item.notes ? (
                    <p className="mt-1.5 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {delCopy.notesLabel}:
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
                            setCorrectingDelId(item.entryId);
                            setLinkedRequestId(null);
                            setCorrDelDraft(deliveryDraftFromItem(item));
                            setCorrDelReason("");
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
                      onSubmit={handleCorrectDelivery}
                      noValidate
                      className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                    >
                      {renderDeliveryFields(
                        `del-corr-${item.entryId}`,
                        corrDelDraft,
                        setCorrDelDraft,
                      )}
                      <div>
                        <label
                          htmlFor={`del-reason-${item.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.correctionReasonLabel}
                        </label>
                        <input
                          id={`del-reason-${item.entryId}`}
                          type="text"
                          required
                          value={corrDelReason}
                          onChange={(e) => setCorrDelReason(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={corrDelSaving}
                          className="mh-btn-primary text-xs"
                        >
                          {corrDelSaving
                            ? delCopy.savingButton
                            : en.clinicClinical.saveCorrectionButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectingDelId(null);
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

        {historyDeliveries.length > 0 ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowDelHistory((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:underline"
            >
              {showDelHistory ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {showDelHistory
                  ? en.pregnancy.detail.hideHistory
                  : `${en.pregnancy.detail.showHistory} (${historyDeliveries.length})`}
              </span>
            </button>
            {showDelHistory ? (
              <div className="mt-2 space-y-2">
                {historyDeliveries.map((item) => (
                  <div
                    key={item.entryId}
                    className="rounded-xl border border-[#230A49]/10 bg-[var(--surface-cream)] p-3 text-xs opacity-80"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--brand-plum)]">
                        {DELIVERY_MODE_LABELS[item.modeOfBirth]} —{" "}
                        {item.deliveryDate}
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

      {/* 2. Maternal Postnatal Care */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {pncCopy.heading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {pncCopy.subtitle}
            </p>
          </div>
          {mode === "clinic" && canWrite && !showAddPnc ? (
            <button
              type="button"
              onClick={() => {
                onError?.(null);
                setAddPncDraft(createEmptyPncDraft());
                setShowAddPnc(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{pncCopy.addButton}</span>
            </button>
          ) : null}
        </div>

        {mode === "clinic" && canWrite && showAddPnc ? (
          <form
            onSubmit={handleAddPnc}
            noValidate
            className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            {renderPncFields("mpnc-add", addPncDraft, setAddPncDraft)}
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={savingPnc}
                className="mh-btn-primary text-xs"
              >
                {savingPnc ? pncCopy.savingButton : pncCopy.saveButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddPnc(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {currentPncs.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {mode === "clinic" ? pncCopy.emptyClinic : pncCopy.emptyMother}
          </p>
        ) : (
          <div className="mt-4 space-y-3.5">
            {currentPncs.map((item) => {
              const isCorrecting = correctingPncId === item.entryId;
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
                      <dt className="text-[var(--text-muted)]">BP</dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.bpSystolic !== null || item.bpDiastolic !== null
                          ? `${item.bpSystolic ?? "–"}/${item.bpDiastolic ?? "–"} mmHg`
                          : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {pncCopy.haemoglobinLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.haemoglobinGdl !== null
                          ? `${item.haemoglobinGdl} g/dL`
                          : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {pncCopy.fpMethodLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.fpMethod ?? formatYesNo(item.fpCounselled, nr)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {pncCopy.phq2ScoreLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.phq2Score !== null ? `${item.phq2Score} / 6` : nr}
                      </dd>
                    </div>
                  </dl>

                  {item.clinicalNotes ? (
                    <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {pncCopy.clinicalNotesLabel}:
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
                            setCorrectingPncId(item.entryId);
                            setLinkedRequestId(null);
                            setCorrPncDraft(pncDraftFromItem(item));
                            setCorrPncReason("");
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
                      onSubmit={handleCorrectPnc}
                      noValidate
                      className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                    >
                      {renderPncFields(
                        `mpnc-corr-${item.entryId}`,
                        corrPncDraft,
                        setCorrPncDraft,
                      )}
                      <div>
                        <label
                          htmlFor={`mpnc-reason-${item.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.correctionReasonLabel}
                        </label>
                        <input
                          id={`mpnc-reason-${item.entryId}`}
                          type="text"
                          required
                          value={corrPncReason}
                          onChange={(e) => setCorrPncReason(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={corrPncSaving}
                          className="mh-btn-primary text-xs"
                        >
                          {corrPncSaving
                            ? pncCopy.savingButton
                            : en.clinicClinical.saveCorrectionButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCorrectingPncId(null);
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

        {historyPncs.length > 0 ? (
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowPncHistory((prev) => !prev)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-purple)] hover:underline"
            >
              {showPncHistory ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {showPncHistory
                  ? en.pregnancy.detail.hideHistory
                  : `${en.pregnancy.detail.showHistory} (${historyPncs.length})`}
              </span>
            </button>
            {showPncHistory ? (
              <div className="mt-2 space-y-2">
                {historyPncs.map((item) => (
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
    </div>
  );
}
