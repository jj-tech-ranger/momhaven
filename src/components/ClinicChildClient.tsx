"use client";

import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  PencilLine,
  Plus,
  RefreshCw,
  ShieldCheck,
  User,
} from "lucide-react";
import Link from "next/link";
import {
  type FormEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ChildPostnatalSection } from "@/components/ChildPostnatalSection";
import { ClinicSensitiveChildEidSection } from "@/components/ClinicSensitiveChildEidSection";
import { GrowthPlot, type GrowthPlotPoint } from "@/components/GrowthPlot";
import type {
  ChildSex,
  ChildState,
  CorrectionRequestState,
  ImmunizationAntigen,
  RecordOrigin,
  RecordType,
  UserRole,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { SerializedChildPostnatalVisit } from "@/lib/phase3-handbook";
import type { VerificationStatus } from "@/lib/pregnancy";

interface ClinicChildImmunization {
  id: string;
  entryId: string;
  antigen: ImmunizationAntigen;
  doseLabel: string;
  dateGiven: string;
  nextVisitDate: string | null;
  isCurrent: boolean;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

interface ClinicChildGrowth extends GrowthPlotPoint {
  isCurrent: boolean;
  creatingClinicId: string | null;
  verifiedBy: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

interface ClinicChildLifecycle {
  id: string;
  entryId: string | null;
  state: ChildState;
  effectiveDate: string;
  isCurrent: boolean;
  origin: RecordOrigin | null;
  creatingClinicId: string | null;
  authorName: string | null;
  clinicName: string | null;
  verificationStatus: VerificationStatus | null;
  changedAt: string;
}

interface ClinicChildCorrectionRequest {
  id: string;
  targetEntryId: string;
  targetRecordType: RecordType;
  note: string;
  status: CorrectionRequestState;
  linkedCorrectionEntryId: string | null;
  resolvedByName: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface ClinicChildData {
  child: {
    id: string;
    storedState: ChildState;
    effectiveState: ChildState;
    fullName: string | null;
    sex: ChildSex;
    dateOfBirth: string;
    dateFirstSeen: string | null;
    birthWeightG: number | null;
    birthLengthCm: number | null;
    elapsedAge: {
      years: number;
      months: number;
      totalCompletedMonths: number;
      label: string;
    };
    createdAt: string;
  };
  mother: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  lifecycleHistory: ClinicChildLifecycle[];
  immunizations: ClinicChildImmunization[];
  growthMeasurements: ClinicChildGrowth[];
  childPostnatalVisits?: SerializedChildPostnatalVisit[];
  correctionRequests: ClinicChildCorrectionRequest[];
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

interface ClinicChildClientProps {
  childId: string;
  userRole: UserRole;
  clinicId: string;
  isDesignatedVerifier: boolean;
  initialCorrectEntryId?: string | null;
  initialRequestId?: string | null;
}

const ALLOWED_ANTIGEN_OPTIONS: ReadonlyArray<ImmunizationAntigen> = [
  "BCG",
  "ORAL_POLIO",
  "IPV",
  "PENTAVALENT",
  "PCV",
  "ROTAVIRUS",
  "MEASLES_RUBELLA",
  "TYPHOID_CONJUGATE",
];

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function ClinicProvenancePills({
  origin,
  authorName,
  clinicName,
  verificationStatus,
  verifiedBy,
}: {
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy?: string | null;
}) {
  const sourceLabel =
    origin === "CLINIC_RECORDED"
      ? clinicName
        ? `${en.pregnancy.provenance.sourceClinic} · ${clinicName}`
        : en.pregnancy.provenance.sourceClinic
      : origin === "MOTHER_REPORTED"
        ? en.pregnancy.provenance.sourceMother
        : en.pregnancy.provenance.sourceSystem;

  const verificationLabel =
    verificationStatus === "VERIFIED"
      ? verifiedBy
        ? `${en.pregnancy.provenance.verificationVerified} · ${en.clinicClinical.verifiedByPrefix} ${verifiedBy}`
        : en.pregnancy.provenance.verificationVerified
      : verificationStatus === "UNVERIFIED"
        ? en.clinicClinical.verificationNotYet
        : en.pregnancy.provenance.verificationNotApplicable;

  return (
    <div className="flex flex-wrap gap-1.5 text-xs">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
          origin === "CLINIC_RECORDED"
            ? "bg-[#230A49] text-white"
            : "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
        }`}
      >
        {origin === "CLINIC_RECORDED" ? (
          <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <User className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        <span>{sourceLabel}</span>
      </span>

      <span className="inline-flex items-center rounded-full bg-[var(--surface-lilac)] px-2.5 py-1 font-medium text-[var(--brand-plum)]">
        {en.pregnancy.provenance.authorPrefix}: {authorName}
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
          verificationStatus === "VERIFIED"
            ? "border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-ink)]"
            : "border border-[#230A49]/15 bg-white text-[var(--brand-plum)]"
        }`}
      >
        {verificationStatus === "VERIFIED" ? (
          <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
        ) : (
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
        )}
        <span>{verificationLabel}</span>
      </span>
    </div>
  );
}

export function ClinicChildClient({
  childId,
  userRole,
  clinicId,
  isDesignatedVerifier,
  initialCorrectEntryId,
  initialRequestId,
}: ClinicChildClientProps) {
  const canWrite = userRole === "HEALTHCARE_WORKER";

  const [data, setData] = useState<ClinicChildData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<403 | 500 | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [phase3CorrectTarget, setPhase3CorrectTarget] = useState<{
    entryId: string;
    requestId: string | null;
  } | null>(null);

  // Add immunization form
  const [showAddImm, setShowAddImm] = useState(false);
  const [immAntigen, setImmAntigen] = useState<ImmunizationAntigen>("BCG");
  const [immDose, setImmDose] = useState("");
  const [immDate, setImmDate] = useState("");
  const [immNextDate, setImmNextDate] = useState("");
  const [immSaving, setImmSaving] = useState(false);

  // Add growth form
  const [showAddGrowth, setShowAddGrowth] = useState(false);
  const [growthDate, setGrowthDate] = useState("");
  const [growthWeight, setGrowthWeight] = useState("");
  const [growthLength, setGrowthLength] = useState("");
  const [growthSaving, setGrowthSaving] = useState(false);

  // Two-step record child's death form
  const [confirmDeathOpen, setConfirmDeathOpen] = useState(false);
  const [deathDate, setDeathDate] = useState("");
  const [deathSaving, setDeathSaving] = useState(false);

  // History toggles
  const [showImmHistory, setShowImmHistory] = useState(false);
  const [showGrowthHistory, setShowGrowthHistory] = useState(false);

  // Verify tracker
  const [verifyingEntryId, setVerifyingEntryId] = useState<string | null>(null);

  // Linked correction state
  const [correctingEntryId, setCorrectingEntryId] = useState<string | null>(
    null,
  );
  const [correctingType, setCorrectingType] = useState<
    "IMMUNIZATION" | "GROWTH_MEASUREMENT" | "CHILD_LIFECYCLE" | null
  >(null);
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrReason, setCorrReason] = useState("");
  const [corrSaving, setCorrSaving] = useState(false);

  // Correction fields (immunization)
  const [corrAntigen, setCorrAntigen] = useState<ImmunizationAntigen>("BCG");
  const [corrDose, setCorrDose] = useState("");
  const [corrImmDate, setCorrImmDate] = useState("");
  const [corrImmNext, setCorrImmNext] = useState("");
  // Correction fields (growth)
  const [corrGrowthDate, setCorrGrowthDate] = useState("");
  const [corrGrowthWeight, setCorrGrowthWeight] = useState("");
  const [corrGrowthLength, setCorrGrowthLength] = useState("");
  // Correction fields (lifecycle)
  const [corrLifecycleState, setCorrLifecycleState] = useState<
    "ACTIVE" | "DECEASED"
  >("ACTIVE");
  const [corrLifecycleDate, setCorrLifecycleDate] = useState("");

  const hasInitializedFromQueryRef = useRef(false);

  const openImmCorrection = useCallback(
    (imm: ClinicChildImmunization, requestId?: string | null) => {
      setCorrectingEntryId(imm.entryId);
      setCorrectingType("IMMUNIZATION");
      setLinkedRequestId(requestId ?? null);
      setCorrAntigen(imm.antigen);
      setCorrDose(imm.doseLabel);
      setCorrImmDate(imm.dateGiven);
      setCorrImmNext(imm.nextVisitDate ?? "");
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  const openGrowthCorrection = useCallback(
    (m: ClinicChildGrowth, requestId?: string | null) => {
      setCorrectingEntryId(m.entryId);
      setCorrectingType("GROWTH_MEASUREMENT");
      setLinkedRequestId(requestId ?? null);
      setCorrGrowthDate(m.measuredDate);
      setCorrGrowthWeight(m.weightKg !== null ? String(m.weightKg) : "");
      setCorrGrowthLength(
        m.lengthHeightCm !== null ? String(m.lengthHeightCm) : "",
      );
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  const openLifecycleCorrection = useCallback(
    (item: ClinicChildLifecycle, requestId?: string | null) => {
      if (!item.entryId) return;
      setCorrectingEntryId(item.entryId);
      setCorrectingType("CHILD_LIFECYCLE");
      setLinkedRequestId(requestId ?? null);
      setCorrLifecycleState(item.state === "DECEASED" ? "ACTIVE" : "DECEASED");
      setCorrLifecycleDate(item.effectiveDate);
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  async function loadRecord() {
    setLoading(true);
    setErrorStatus(null);
    try {
      const response = await fetch(`/api/clinic/children/${childId}`, {
        method: "GET",
        cache: "no-store",
      });
      if (response.status === 403) {
        setErrorStatus(403);
        return;
      }
      if (!response.ok) {
        setErrorStatus(500);
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as { data?: ClinicChildData } | null;
      if (!payload?.data) {
        setErrorStatus(500);
        return;
      }
      setData(payload.data);
    } catch {
      setErrorStatus(500);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const response = await fetch(`/api/clinic/children/${childId}`, {
          method: "GET",
          cache: "no-store",
        });
        if (cancelled) return;
        if (response.status === 403) {
          setErrorStatus(403);
          return;
        }
        if (!response.ok) {
          setErrorStatus(500);
          return;
        }
        const payload = (await response
          .json()
          .catch(() => null)) as { data?: ClinicChildData } | null;
        if (cancelled) return;
        if (!payload?.data) {
          setErrorStatus(500);
          return;
        }
        const fetched = payload.data;
        setErrorStatus(null);
        setData(fetched);

        if (
          canWrite &&
          !hasInitializedFromQueryRef.current &&
          initialCorrectEntryId
        ) {
          hasInitializedFromQueryRef.current = true;
          const imm = fetched.immunizations.find(
            (x) => x.entryId === initialCorrectEntryId,
          );
          if (imm) {
            openImmCorrection(imm, initialRequestId);
          } else {
            const g = fetched.growthMeasurements.find(
              (x) => x.entryId === initialCorrectEntryId,
            );
            if (g) {
              openGrowthCorrection(g, initialRequestId);
            } else {
              const lc = fetched.lifecycleHistory.find(
                (x) => x.entryId === initialCorrectEntryId,
              );
              if (lc) {
                openLifecycleCorrection(lc, initialRequestId);
              } else if (
                (fetched.childPostnatalVisits ?? []).some(
                  (v) => v.entryId === initialCorrectEntryId,
                ) ||
                fetched.correctionRequests.some(
                  (r) =>
                    r.targetEntryId === initialCorrectEntryId &&
                    r.targetRecordType === "EXPOSED_INFANT_EID",
                )
              ) {
                setPhase3CorrectTarget({
                  entryId: initialCorrectEntryId,
                  requestId: initialRequestId ?? null,
                });
              }
            }
          }
        }
      } catch {
        if (!cancelled) {
          setErrorStatus(500);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [
    childId,
    canWrite,
    initialCorrectEntryId,
    initialRequestId,
    openImmCorrection,
    openGrowthCorrection,
    openLifecycleCorrection,
  ]);

  async function handleVerify(entryId: string) {
    if (verifyingEntryId) return;
    setVerifyingEntryId(entryId);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/clinic/entries/${entryId}/verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        setStatusNotice(en.clinicClinical.verifiedNotice);
        await loadRecord();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setVerifyingEntryId(null);
    }
  }

  async function handleAddImm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (immSaving) return;
    setImmSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "IMMUNIZATION",
          childId,
          antigen: immAntigen,
          doseLabel: immDose.trim(),
          dateGiven: immDate.trim(),
          nextVisitDate:
            immNextDate.trim().length > 0 ? immNextDate.trim() : null,
        }),
      });
      if (response.ok) {
        setShowAddImm(false);
        setImmDose("");
        setImmDate("");
        setImmNextDate("");
        setStatusNotice(en.clinicClinical.entrySavedNotice);
        await loadRecord();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setImmSaving(false);
    }
  }

  async function handleAddGrowth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (growthSaving) return;
    setGrowthSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "GROWTH_MEASUREMENT",
          childId,
          measuredDate: growthDate.trim(),
          weightKg: parseOptionalNumber(growthWeight),
          lengthHeightCm: parseOptionalNumber(growthLength),
        }),
      });
      if (response.ok) {
        setShowAddGrowth(false);
        setGrowthDate("");
        setGrowthWeight("");
        setGrowthLength("");
        setStatusNotice(en.clinicClinical.entrySavedNotice);
        await loadRecord();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setGrowthSaving(false);
    }
  }

  async function handleRecordDeath(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deathSaving) return;
    setDeathSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "CHILD_LIFECYCLE",
          childId,
          effectiveDate: deathDate.trim(),
        }),
      });
      if (response.ok) {
        setConfirmDeathOpen(false);
        setDeathDate("");
        setStatusNotice(en.childDetail.lifecycle.deathSavedNotice);
        await loadRecord();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setDeathSaving(false);
    }
  }

  async function handleCorrectionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingEntryId || !correctingType || corrSaving) return;
    setCorrSaving(true);
    setActionError(null);
    setStatusNotice(null);

    let payload: Record<string, unknown>;
    if (correctingType === "IMMUNIZATION") {
      payload = {
        antigen: corrAntigen,
        doseLabel: corrDose.trim(),
        dateGiven: corrImmDate.trim(),
        nextVisitDate:
          corrImmNext.trim().length > 0 ? corrImmNext.trim() : null,
      };
    } else if (correctingType === "GROWTH_MEASUREMENT") {
      payload = {
        measuredDate: corrGrowthDate.trim(),
        weightKg: parseOptionalNumber(corrGrowthWeight),
        lengthHeightCm: parseOptionalNumber(corrGrowthLength),
      };
    } else {
      payload = {
        state: corrLifecycleState,
        effectiveDate: corrLifecycleDate.trim(),
      };
    }

    try {
      const response = await fetch(
        `/api/clinic/entries/${correctingEntryId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: corrReason.trim(),
            correctionRequestId: linkedRequestId,
            payload,
          }),
        },
      );
      if (response.ok) {
        setCorrectingEntryId(null);
        setCorrectingType(null);
        setLinkedRequestId(null);
        setCorrReason("");
        setStatusNotice(en.clinicClinical.correctionSavedNotice);
        await loadRecord();
        return;
      }
      const errBody = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(errBody?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setCorrSaving(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="mh-card p-6 text-sm text-[var(--text-muted)]">
        {en.common.loading}
      </div>
    );
  }

  if (errorStatus === 403) {
    return (
      <div className="space-y-4">
        <Link
          href="/clinic/records"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.clinicRecords.backToRecords}</span>
        </Link>
        <div
          role="alert"
          className="mh-card flex items-start gap-3 p-6 text-sm font-medium text-[var(--status-error-ink)]"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{en.clinicRecords.forbiddenError}</span>
        </div>
      </div>
    );
  }

  if (errorStatus === 500 || !data) {
    return (
      <div className="space-y-4">
        <Link
          href="/clinic/records"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.clinicRecords.backToRecords}</span>
        </Link>
        <div
          role="alert"
          className="mh-card flex flex-wrap items-center justify-between gap-4 p-6 text-sm font-medium text-[var(--status-error-ink)]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0"
              aria-hidden="true"
            />
            <span>{en.clinicRecords.loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadRecord()}
            className="mh-btn-secondary gap-1.5 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{en.clinicRecords.retryButton}</span>
          </button>
        </div>
      </div>
    );
  }

  const isActive = data.child.effectiveState === "ACTIVE";
  const isTrackingEnded = data.child.effectiveState === "TRACKING_ENDED";
  const isDeceased = data.child.effectiveState === "DECEASED";

  const childPostnatalVisits = data.childPostnatalVisits ?? [];

  const allPredecessors = new Set<string>([
    ...data.immunizations.flatMap((i) =>
      i.predecessorEntryId ? [i.predecessorEntryId] : [],
    ),
    ...data.growthMeasurements.flatMap((g) =>
      g.predecessorEntryId ? [g.predecessorEntryId] : [],
    ),
    ...childPostnatalVisits.flatMap((v) =>
      v.predecessorEntryId ? [v.predecessorEntryId] : [],
    ),
  ]);

  const currentImm = data.immunizations.filter((i) => i.isCurrent);
  const historyImm = data.immunizations.filter((i) => !i.isCurrent);
  const currentGrowth = data.growthMeasurements.filter((g) => g.isCurrent);
  const historyGrowth = data.growthMeasurements.filter((g) => !g.isCurrent);
  const openRequests = data.correctionRequests.filter(
    (req) => req.status === "OPEN",
  );

  const immReasonByPredecessorId = new Map<string, string>();
  for (const imm of data.immunizations) {
    if (imm.predecessorEntryId && imm.correctionReason) {
      immReasonByPredecessorId.set(imm.predecessorEntryId, imm.correctionReason);
    }
  }

  const growthReasonByPredecessorId = new Map<string, string>();
  for (const g of data.growthMeasurements) {
    if (g.predecessorEntryId && g.correctionReason) {
      growthReasonByPredecessorId.set(g.predecessorEntryId, g.correctionReason);
    }
  }

  function canCorrectEntry(entry: {
    entryId: string | null;
    isCurrent: boolean;
    origin: RecordOrigin | null;
    creatingClinicId: string | null;
  }): boolean {
    if (
      !canWrite ||
      !entry.entryId ||
      !entry.isCurrent ||
      allPredecessors.has(entry.entryId)
    ) {
      return false;
    }
    if (entry.origin === "MOTHER_REPORTED") {
      return true;
    }
    return (
      entry.origin === "CLINIC_RECORDED" && entry.creatingClinicId === clinicId
    );
  }

  function canVerifyEntry(entry: {
    entryId: string | null;
    origin: RecordOrigin | null;
    creatingClinicId: string | null;
    verificationStatus: VerificationStatus | null;
  }): boolean {
    return (
      canWrite &&
      isDesignatedVerifier &&
      Boolean(entry.entryId) &&
      entry.origin === "CLINIC_RECORDED" &&
      entry.creatingClinicId === clinicId &&
      entry.verificationStatus === "UNVERIFIED"
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/clinic/records"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.clinicRecords.backToRecords}</span>
        </Link>
        {!canWrite ? (
          <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
            {en.clinicRecords.readOnlyBadge}
          </span>
        ) : null}
      </div>

      {/* Child Overview & Basic Mother Contact (AC-21: no delivery/birth reports, no reminder prefs) */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
              {data.child.fullName ?? en.children.unnamedChild}
            </h1>
            <p className="mt-1 text-xs font-semibold text-[var(--brand-plum)]">
              {en.childDetail.elapsedAgeLabel}: {data.child.elapsedAge.label}
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
            {en.children.states[data.child.effectiveState]}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 rounded-2xl bg-[var(--surface-lilac)]/60 p-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.childDetail.dobLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {data.child.dateOfBirth}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.childDetail.sexLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {en.birth.sexOptions[data.child.sex]}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.clinicRecords.motherPrefix}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {data.mother.fullName}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.clinicClinical.emailLabel}
            </dt>
            <dd className="mt-0.5 break-all font-medium text-[var(--text-charcoal)]">
              {data.mother.email}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.clinicClinical.phoneLabel}
            </dt>
            <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
              {data.mother.phone ?? en.clinicClinical.notRecorded}
            </dd>
          </div>
          {data.child.birthWeightG !== null ||
          data.child.birthLengthCm !== null ? (
            <div>
              <dt className="font-semibold text-[var(--text-muted)]">
                {en.childDetail.birthWeightLabel} /{" "}
                {en.childDetail.birthLengthLabel}
              </dt>
              <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                {data.child.birthWeightG !== null
                  ? `${data.child.birthWeightG} g`
                  : "—"}{" "}
                /{" "}
                {data.child.birthLengthCm !== null
                  ? `${data.child.birthLengthCm} cm`
                  : "—"}
              </dd>
            </div>
          ) : null}
        </dl>

        {isTrackingEnded ? (
          <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3 text-sm font-medium text-[var(--brand-plum)]">
            {en.childDetail.trackingEndedBanner}
          </div>
        ) : null}

        {isDeceased ? (
          <div className="mt-4 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)] px-4 py-3 text-sm font-medium text-[var(--brand-plum)]">
            {en.childDetail.deceasedBanner}
          </div>
        ) : null}
      </section>

      <div aria-live="polite" className="space-y-2">
        {statusNotice ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusNotice}</span>
          </div>
        ) : null}
        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
        ) : null}
      </div>

      {openRequests.length > 0 ? (
        <section className="rounded-3xl border border-[#5B21B6]/25 bg-[var(--surface-lilac)] p-5">
          <h2 className="text-sm font-bold text-[var(--brand-plum)]">
            {en.clinicClinical.openRequestsHeading} ({openRequests.length})
          </h2>
          <div className="mt-3 space-y-2.5">
            {openRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-3.5 text-xs"
              >
                <div>
                  <p className="font-bold text-[var(--brand-plum)]">
                    {en.clinicCorrections.recordTypes[req.targetRecordType]}
                  </p>
                  <p className="mt-0.5 text-[var(--text-charcoal)]">
                    {req.note}
                  </p>
                </div>
                {canWrite ? (
                  <button
                    type="button"
                    onClick={() => {
                      const imm = data.immunizations.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (imm) {
                        openImmCorrection(imm, req.id);
                        return;
                      }
                      const g = data.growthMeasurements.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (g) {
                        openGrowthCorrection(g, req.id);
                        return;
                      }
                      const lc = data.lifecycleHistory.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (lc) {
                        openLifecycleCorrection(lc, req.id);
                        return;
                      }
                      if (
                        childPostnatalVisits.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        req.targetRecordType === "EXPOSED_INFANT_EID"
                      ) {
                        setPhase3CorrectTarget({
                          entryId: req.targetEntryId,
                          requestId: req.id,
                        });
                      }
                    }}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
                  >
                    <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{en.clinicClinical.resolveRequestButton}</span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Immunizations Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.childDetail.immunizations.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {en.childDetail.immunizations.subtitle}
            </p>
          </div>
          {canWrite && isActive && !showAddImm ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddImm(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.addImmunizationButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && isActive && showAddImm ? (
          <form
            onSubmit={handleAddImm}
            noValidate
            className="mt-4 space-y-3.5 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="c-imm-antigen"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.antigenLabel}
                </label>
                <select
                  id="c-imm-antigen"
                  value={immAntigen}
                  onChange={(e) =>
                    setImmAntigen(e.target.value as ImmunizationAntigen)
                  }
                  className="mh-input mt-1"
                >
                  {ALLOWED_ANTIGEN_OPTIONS.map((a) => (
                    <option key={a} value={a}>
                      {en.childDetail.antigens[a]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="c-imm-dose"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.doseLabel}
                </label>
                <input
                  id="c-imm-dose"
                  type="text"
                  required
                  value={immDose}
                  onChange={(e) => setImmDose(e.target.value)}
                  placeholder={en.childDetail.immunizations.dosePlaceholder}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-imm-date"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.dateGivenLabel}
                </label>
                <input
                  id="c-imm-date"
                  type="date"
                  required
                  value={immDate}
                  onChange={(e) => setImmDate(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-imm-next"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.nextVisitLabel}
                </label>
                <input
                  id="c-imm-next"
                  type="date"
                  value={immNextDate}
                  onChange={(e) => setImmNextDate(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={immSaving}
                className="mh-btn-primary text-xs"
              >
                {immSaving
                  ? en.clinicClinical.savingEntryButton
                  : en.clinicClinical.saveEntryButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddImm(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {currentImm.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {en.childDetail.immunizations.emptyTitle}
          </p>
        ) : (
          <div className="mt-4 space-y-3">
            {currentImm.map((imm) => {
              const isCorrecting =
                correctingEntryId === imm.entryId &&
                correctingType === "IMMUNIZATION";
              return (
                <article
                  key={imm.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                        {en.childDetail.antigens[imm.antigen]} · {imm.doseLabel}
                      </h3>
                      <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {en.childDetail.currentBadge}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {imm.dateGiven}
                    </span>
                  </div>
                  {imm.nextVisitDate ? (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {en.childDetail.immunizations.nextVisitLabel}:{" "}
                      <strong className="text-[var(--text-charcoal)]">
                        {imm.nextVisitDate}
                      </strong>
                    </p>
                  ) : null}
                  <div className="mt-3">
                    <ClinicProvenancePills
                      origin={imm.origin}
                      authorName={imm.authorName}
                      clinicName={imm.clinicName}
                      verificationStatus={imm.verificationStatus}
                      verifiedBy={imm.verifiedBy}
                    />
                  </div>
                  {imm.correctionReason ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      <strong className="font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.reasonPrefix}
                      </strong>{" "}
                      {imm.correctionReason}
                    </p>
                  ) : null}
                  {canWrite && !isCorrecting ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canCorrectEntry(imm) ? (
                        <button
                          type="button"
                          onClick={() => openImmCorrection(imm)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                        >
                          <PencilLine
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{en.clinicClinical.correctButton}</span>
                        </button>
                      ) : null}
                      {canVerifyEntry(imm) ? (
                        <button
                          type="button"
                          disabled={verifyingEntryId === imm.entryId}
                          onClick={() => void handleVerify(imm.entryId)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>
                            {verifyingEntryId === imm.entryId
                              ? en.clinicClinical.verifyingButton
                              : en.clinicClinical.verifyButton}
                          </span>
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {canWrite && isCorrecting ? (
                    <form
                      onSubmit={handleCorrectionSubmit}
                      noValidate
                      className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                    >
                      <p className="text-xs font-bold text-[var(--brand-plum)]">
                        {en.clinicClinical.correctingHeading}
                      </p>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`ci-ant-${imm.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.childDetail.immunizations.antigenLabel}
                          </label>
                          <select
                            id={`ci-ant-${imm.entryId}`}
                            value={corrAntigen}
                            onChange={(e) =>
                              setCorrAntigen(
                                e.target.value as ImmunizationAntigen,
                              )
                            }
                            className="mh-input mt-1"
                          >
                            {ALLOWED_ANTIGEN_OPTIONS.map((a) => (
                              <option key={a} value={a}>
                                {en.childDetail.antigens[a]}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`ci-dose-${imm.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.childDetail.immunizations.doseLabel}
                          </label>
                          <input
                            id={`ci-dose-${imm.entryId}`}
                            type="text"
                            required
                            value={corrDose}
                            onChange={(e) => setCorrDose(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ci-date-${imm.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.childDetail.immunizations.dateGivenLabel}
                          </label>
                          <input
                            id={`ci-date-${imm.entryId}`}
                            type="date"
                            required
                            value={corrImmDate}
                            onChange={(e) => setCorrImmDate(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ci-next-${imm.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.childDetail.immunizations.nextVisitLabel}
                          </label>
                          <input
                            id={`ci-next-${imm.entryId}`}
                            type="date"
                            value={corrImmNext}
                            onChange={(e) => setCorrImmNext(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`ci-reason-${imm.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.correctionReasonLabel}
                        </label>
                        <input
                          id={`ci-reason-${imm.entryId}`}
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
                            setCorrectingEntryId(null);
                            setCorrectingType(null);
                            setLinkedRequestId(null);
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

        {historyImm.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowImmHistory((p) => !p)}
              aria-expanded={showImmHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showImmHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} ({historyImm.length})
              </span>
            </button>
            {showImmHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyImm.map((imm) => {
                  const reason =
                    immReasonByPredecessorId.get(imm.entryId) ??
                    imm.correctionReason;
                  return (
                    <div
                      key={imm.entryId}
                      className="rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-3.5 text-xs opacity-80"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[var(--brand-plum)]">
                          {en.childDetail.antigens[imm.antigen]} ·{" "}
                          {imm.doseLabel} · {imm.dateGiven}
                        </p>
                        <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          {en.childDetail.supersededBadge}
                        </span>
                      </div>
                      <div className="mt-2">
                        <ClinicProvenancePills
                          origin={imm.origin}
                          authorName={imm.authorName}
                          clinicName={imm.clinicName}
                          verificationStatus={imm.verificationStatus}
                          verifiedBy={imm.verifiedBy}
                        />
                      </div>
                      {reason ? (
                        <p className="mt-2 text-[var(--text-muted)]">
                          <strong className="font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.reasonPrefix}
                          </strong>{" "}
                          {reason}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Growth (Plot-Only) Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.childDetail.growth.heading}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {en.childDetail.growth.subtitle}
            </p>
          </div>
          {canWrite && isActive && !showAddGrowth ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddGrowth(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.addGrowthButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && isActive && showAddGrowth ? (
          <form
            onSubmit={handleAddGrowth}
            noValidate
            className="mt-4 space-y-3.5 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="c-gr-date"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.growth.measuredDateLabel}
                </label>
                <input
                  id="c-gr-date"
                  type="date"
                  required
                  value={growthDate}
                  onChange={(e) => setGrowthDate(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-gr-wt"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.growth.colWeight}
                </label>
                <input
                  id="c-gr-wt"
                  type="number"
                  step="0.01"
                  value={growthWeight}
                  onChange={(e) => setGrowthWeight(e.target.value)}
                  placeholder={en.childDetail.growth.weightPlaceholder}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-gr-len"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.growth.colLength}
                </label>
                <input
                  id="c-gr-len"
                  type="number"
                  step="0.1"
                  value={growthLength}
                  onChange={(e) => setGrowthLength(e.target.value)}
                  placeholder={en.childDetail.growth.lengthPlaceholder}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={growthSaving}
                className="mh-btn-primary text-xs"
              >
                {growthSaving
                  ? en.clinicClinical.savingEntryButton
                  : en.clinicClinical.saveEntryButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddGrowth(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4 space-y-4">
          {data.growthMeasurements.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              {en.childDetail.growth.emptyTitle}
            </p>
          ) : (
            <>
              <GrowthPlot points={data.growthMeasurements} />

              {canWrite ? (
                <div className="space-y-3 pt-2">
                  {currentGrowth.map((m) => {
                    const isCorrecting =
                      correctingEntryId === m.entryId &&
                      correctingType === "GROWTH_MEASUREMENT";
                    return (
                      <article
                        key={m.entryId}
                        className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[var(--brand-plum)]">
                              {m.measuredDate} ({m.elapsedAgeLabel})
                            </span>
                            <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                              {en.childDetail.currentBadge}
                            </span>
                          </div>
                          <span className="font-semibold text-[var(--text-charcoal)]">
                            {m.weightKg !== null ? `${m.weightKg} kg` : "—"} ·{" "}
                            {m.lengthHeightCm !== null
                              ? `${m.lengthHeightCm} cm`
                              : "—"}
                          </span>
                        </div>
                        <div className="mt-2.5">
                          <ClinicProvenancePills
                            origin={m.origin}
                            authorName={m.authorName}
                            clinicName={m.clinicName}
                            verificationStatus={m.verificationStatus}
                            verifiedBy={m.verifiedBy}
                          />
                        </div>
                        {m.correctionReason ? (
                          <p className="mt-2 text-xs text-[var(--text-muted)]">
                            <strong className="font-semibold text-[var(--brand-plum)]">
                              {en.pregnancy.detail.reasonPrefix}
                            </strong>{" "}
                            {m.correctionReason}
                          </p>
                        ) : null}
                        {!isCorrecting ? (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {canCorrectEntry(m) ? (
                              <button
                                type="button"
                                onClick={() => openGrowthCorrection(m)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                              >
                                <PencilLine
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>{en.clinicClinical.correctButton}</span>
                              </button>
                            ) : null}
                            {canVerifyEntry(m) ? (
                              <button
                                type="button"
                                disabled={verifyingEntryId === m.entryId}
                                onClick={() => void handleVerify(m.entryId)}
                                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                              >
                                <ShieldCheck
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>
                                  {verifyingEntryId === m.entryId
                                    ? en.clinicClinical.verifyingButton
                                    : en.clinicClinical.verifyButton}
                                </span>
                              </button>
                            ) : null}
                          </div>
                        ) : (
                          <form
                            onSubmit={handleCorrectionSubmit}
                            noValidate
                            className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                          >
                            <p className="text-xs font-bold text-[var(--brand-plum)]">
                              {en.clinicClinical.correctingHeading}
                            </p>
                            <div className="grid gap-3 sm:grid-cols-3">
                              <div>
                                <label
                                  htmlFor={`cg-date-${m.entryId}`}
                                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                                >
                                  {en.childDetail.growth.measuredDateLabel}
                                </label>
                                <input
                                  id={`cg-date-${m.entryId}`}
                                  type="date"
                                  required
                                  value={corrGrowthDate}
                                  onChange={(e) =>
                                    setCorrGrowthDate(e.target.value)
                                  }
                                  className="mh-input mt-1"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`cg-wt-${m.entryId}`}
                                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                                >
                                  {en.childDetail.growth.colWeight}
                                </label>
                                <input
                                  id={`cg-wt-${m.entryId}`}
                                  type="number"
                                  step="0.01"
                                  value={corrGrowthWeight}
                                  onChange={(e) =>
                                    setCorrGrowthWeight(e.target.value)
                                  }
                                  className="mh-input mt-1"
                                />
                              </div>
                              <div>
                                <label
                                  htmlFor={`cg-len-${m.entryId}`}
                                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                                >
                                  {en.childDetail.growth.colLength}
                                </label>
                                <input
                                  id={`cg-len-${m.entryId}`}
                                  type="number"
                                  step="0.1"
                                  value={corrGrowthLength}
                                  onChange={(e) =>
                                    setCorrGrowthLength(e.target.value)
                                  }
                                  className="mh-input mt-1"
                                />
                              </div>
                            </div>
                            <div>
                              <label
                                htmlFor={`cg-reason-${m.entryId}`}
                                className="block text-xs font-semibold text-[var(--brand-plum)]"
                              >
                                {en.clinicClinical.correctionReasonLabel}
                              </label>
                              <input
                                id={`cg-reason-${m.entryId}`}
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
                                  setCorrectingEntryId(null);
                                  setCorrectingType(null);
                                  setLinkedRequestId(null);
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
              ) : null}
            </>
          )}
        </div>

        {historyGrowth.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowGrowthHistory((p) => !p)}
              aria-expanded={showGrowthHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showGrowthHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} ({historyGrowth.length})
              </span>
            </button>
            {showGrowthHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyGrowth.map((m) => {
                  const reason =
                    growthReasonByPredecessorId.get(m.entryId) ??
                    m.correctionReason;
                  return (
                    <div
                      key={m.entryId}
                      className="rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-3.5 text-xs opacity-80"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-semibold text-[var(--brand-plum)]">
                          {m.measuredDate} ·{" "}
                          {m.weightKg !== null ? `${m.weightKg} kg` : "—"} ·{" "}
                          {m.lengthHeightCm !== null
                            ? `${m.lengthHeightCm} cm`
                            : "—"}
                        </p>
                        <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                          {en.childDetail.supersededBadge}
                        </span>
                      </div>
                      <div className="mt-2">
                        <ClinicProvenancePills
                          origin={m.origin}
                          authorName={m.authorName}
                          clinicName={m.clinicName}
                          verificationStatus={m.verificationStatus}
                          verifiedBy={m.verifiedBy}
                        />
                      </div>
                      {reason ? (
                        <p className="mt-2 text-[var(--text-muted)]">
                          <strong className="font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.detail.reasonPrefix}
                          </strong>{" "}
                          {reason}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Lifecycle & History + Two-Step Death Recording (HEALTHCARE_WORKER only) */}
      <section className="mh-card p-6">
        <h2 className="text-lg font-bold text-[var(--brand-plum)]">
          {en.childDetail.lifecycle.heading}
        </h2>
        <div className="mt-4 space-y-3">
          {data.lifecycleHistory.map((item) => {
            const isCorrecting =
              Boolean(item.entryId) &&
              correctingEntryId === item.entryId &&
              correctingType === "CHILD_LIFECYCLE";

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 font-semibold text-[var(--brand-plum)]">
                    {en.children.states[item.state]}
                  </span>
                  <span className="font-semibold text-[var(--text-charcoal)]">
                    {en.childDetail.lifecycle.effectiveDatePrefix}:{" "}
                    {item.effectiveDate}
                  </span>
                </div>
                {item.origin && item.authorName && item.verificationStatus ? (
                  <div className="mt-2.5">
                    <ClinicProvenancePills
                      origin={item.origin}
                      authorName={item.authorName}
                      clinicName={item.clinicName}
                      verificationStatus={item.verificationStatus}
                    />
                  </div>
                ) : null}
                {canWrite && item.entryId && !isCorrecting ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canCorrectEntry(item) ? (
                      <button
                        type="button"
                        onClick={() => openLifecycleCorrection(item)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                      >
                        <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{en.clinicClinical.correctButton}</span>
                      </button>
                    ) : null}
                    {canVerifyEntry(item) ? (
                      <button
                        type="button"
                        disabled={verifyingEntryId === item.entryId}
                        onClick={() => {
                          if (item.entryId) void handleVerify(item.entryId);
                        }}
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
                {canWrite && isCorrecting ? (
                  <form
                    onSubmit={handleCorrectionSubmit}
                    noValidate
                    className="mt-4 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                  >
                    <p className="text-xs font-bold text-[var(--brand-plum)]">
                      {en.clinicClinical.correctingHeading}
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`clc-state-${item.id}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.lifecycleStateLabel}
                        </label>
                        <select
                          id={`clc-state-${item.id}`}
                          value={corrLifecycleState}
                          onChange={(e) =>
                            setCorrLifecycleState(
                              e.target.value as "ACTIVE" | "DECEASED",
                            )
                          }
                          className="mh-input mt-1"
                        >
                          <option value="ACTIVE">
                            {en.children.states.ACTIVE}
                          </option>
                          <option value="DECEASED">
                            {en.children.states.DECEASED}
                          </option>
                        </select>
                      </div>
                      <div>
                        <label
                          htmlFor={`clc-date-${item.id}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.lifecycleEffectiveDateLabel}
                        </label>
                        <input
                          id={`clc-date-${item.id}`}
                          type="date"
                          required
                          value={corrLifecycleDate}
                          onChange={(e) => setCorrLifecycleDate(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor={`clc-reason-${item.id}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`clc-reason-${item.id}`}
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
                          setCorrectingEntryId(null);
                          setCorrectingType(null);
                          setLinkedRequestId(null);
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

        {canWrite && !isDeceased ? (
          <div className="mt-6 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-5">
            <h3 className="text-sm font-bold text-[var(--brand-plum)]">
              {en.childDetail.lifecycle.deathSectionHeading}
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {en.childDetail.lifecycle.deathSectionBody}
            </p>
            {!confirmDeathOpen ? (
              <div className="mt-3">
                <button
                  type="button"
                  onClick={() => {
                    setActionError(null);
                    setConfirmDeathOpen(true);
                  }}
                  className="inline-flex min-h-10 items-center justify-center rounded-full border border-[#230A49]/20 bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                >
                  {en.childDetail.lifecycle.deathTriggerButton}
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleRecordDeath}
                noValidate
                className="mt-4 space-y-3 rounded-2xl border border-[#230A49]/15 bg-white p-4"
              >
                <p className="text-xs font-bold text-[var(--brand-plum)]">
                  {en.childDetail.lifecycle.deathConfirmHeading}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  {en.childDetail.lifecycle.deathConfirmBody}
                </p>
                <div>
                  <label
                    htmlFor="clinic-child-death-date"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.childDetail.lifecycle.deathDateLabel}
                  </label>
                  <input
                    id="clinic-child-death-date"
                    type="date"
                    required
                    value={deathDate}
                    onChange={(e) => setDeathDate(e.target.value)}
                    className="mh-input mt-1"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={deathSaving}
                    className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--brand-plum)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                  >
                    {deathSaving
                      ? en.childDetail.lifecycle.deathSavingButton
                      : en.childDetail.lifecycle.deathConfirmButton}
                  </button>
                  <button
                    type="button"
                    disabled={deathSaving}
                    onClick={() => setConfirmDeathOpen(false)}
                    className="mh-btn-secondary text-xs"
                  >
                    {en.childDetail.lifecycle.cancelButton}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </section>

      {/* Baby Postnatal Care (MOH216 Pages 24-25) */}
      <ChildPostnatalSection
        mode="clinic"
        childId={childId}
        items={childPostnatalVisits}
        isActive={isActive}
        canWrite={canWrite}
        clinicId={clinicId}
        isDesignatedVerifier={isDesignatedVerifier}
        allPredecessors={allPredecessors}
        verifyingEntryId={verifyingEntryId}
        activeCorrectEntryId={phase3CorrectTarget?.entryId ?? null}
        activeRequestId={phase3CorrectTarget?.requestId ?? null}
        onClearActiveCorrection={() => setPhase3CorrectTarget(null)}
        onVerify={(entryId) => void handleVerify(entryId)}
        onMutated={loadRecord}
        onNotice={(msg) => setStatusNotice(msg)}
        onError={(err) => setActionError(err)}
      />

      {/* Restricted EID / Exposed-Infant Section (HEALTHCARE_WORKER ONLY, Audited) */}
      {canWrite ? (
        <ClinicSensitiveChildEidSection
          childId={childId}
          clinicId={clinicId}
          isActive={isActive}
          isDesignatedVerifier={isDesignatedVerifier}
          activeCorrectEntryId={phase3CorrectTarget?.entryId ?? null}
          activeRequestId={phase3CorrectTarget?.requestId ?? null}
          onClearActiveCorrection={() => setPhase3CorrectTarget(null)}
          onNotice={(msg) => setStatusNotice(msg)}
          onError={(err) => setActionError(err)}
        />
      ) : null}
    </div>
  );
}
