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
  Trash2,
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
import { AntenatalInvestigationsSection } from "@/components/AntenatalInvestigationsSection";
import {
  ClinicAncExpandedFields,
  createEmptyExpandedAncDraft,
  type ExpandedAncDraft,
  expandedAncDraftFromEntry,
  serializeExpandedAncDraft,
} from "@/components/ClinicAncExpandedFields";
import { ClinicSensitivePregnancySection } from "@/components/ClinicSensitivePregnancySection";
import { DeliveryAndPostnatalSection } from "@/components/DeliveryAndPostnatalSection";
import {
  bookingDraftFromProfile,
  type BookingProfileDraft,
  createEmptyBookingProfileDraft,
  MaternalBookingProfileForm,
  MaternalBookingProfileSummaryCard,
  serializeBookingProfileDraft,
} from "@/components/MaternalBookingProfileSection";
import { MaternalWeightPlot } from "@/components/MaternalWeightPlot";
import { OpocusFindingsSection } from "@/components/OpocusFindingsSection";
import { PreventiveInterventionsSection } from "@/components/PreventiveInterventionsSection";
import type {
  BirthOutcome,
  ChildSex,
  CorrectionRequestState,
  PregnancyState,
  ProposalState,
  RecordOrigin,
  RecordType,
  UserRole,
} from "@/generated/prisma/client";
import {
  ANC_CONTACT_NUMBERS,
  buildMaternalWeightPlotPoints,
  DANGER_SIGN_CODES,
  DANGER_SIGN_LABELS,
  type DangerSignsMap,
  type SerializedAntenatalInvestigation,
  type SerializedMaternalBookingProfile,
  type SerializedOpocusFinding,
  type SerializedPreventiveIntervention,
  URINALYSIS_FINDING_LABELS,
  type UrinalysisFindingCode,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";
import type {
  SerializedDeliveryRecord,
  SerializedMaternalPostnatalVisit,
} from "@/lib/phase3-handbook";
import type { GestationalEstimate, VerificationStatus } from "@/lib/pregnancy";

interface ClinicDatingEntry {
  id: string;
  entryId: string;
  lmpDate: string | null;
  eddDate: string | null;
  isCurrent: boolean;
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

interface ClinicAncContact {
  id: string;
  entryId: string;
  origin: RecordOrigin;
  creatingClinicId: string | null;
  contactNumber: number;
  contactDate: string;
  nextVisitDate: string | null;
  isCurrent: boolean;
  recordedGestation: string | null;
  weightKg: number | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  hbGDl: number | null;
  muacCm: number | null;
  fundalHeightCm: number | null;
  presentation: string | null;
  lie: string | null;
  fetalHeartRate: number | null;
  fetalMovement: boolean | null;
  urinalysisDone: boolean | null;
  urinalysisFindings: UrinalysisFindingCode[] | null;
  pallorPresent: boolean | null;
  opocusDone: boolean | null;
  phq2Q1: number | null;
  phq2Q2: number | null;
  phq2Score: number | null;
  dangerSigns: DangerSignsMap | null;
  dangerSignsAction: string | null;
  clinicalNotes: string | null;
  referralNotes: string | null;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

interface ClinicNewbornOutcome {
  id: string;
  outcomeIndex: number;
  label: string;
  childProfileId: string | null;
  proposalId: string | null;
  proposalState: ProposalState | null;
}

interface ClinicBirthReport {
  id: string;
  entryId: string;
  newbornOutcomeId: string;
  birthDate: string;
  birthTime: string | null;
  modeOfBirth: string;
  outcome: BirthOutcome;
  placeOfBirth: string;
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

interface ClinicCorrectionRequestItem {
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

interface ClinicPregnancyData {
  pregnancy: {
    id: string;
    currentState: PregnancyState;
    createdAt: string;
    closedAt: string | null;
  };
  mother: {
    id: string;
    fullName: string;
    dateOfBirth: string;
    email: string;
    phone: string | null;
  };
  obstetricSummary?: {
    entryId: string;
    gravida: number | null;
    parity: number | null;
    origin: RecordOrigin;
    authorName: string;
    clinicName: string | null;
    verificationStatus: VerificationStatus;
  } | null;
  gestationalEstimate: GestationalEstimate | null;
  maternalBookingProfiles?: SerializedMaternalBookingProfile[];
  datingEntries: ClinicDatingEntry[];
  ancContacts: ClinicAncContact[];
  antenatalInvestigations?: SerializedAntenatalInvestigation[];
  opocusFindings?: SerializedOpocusFinding[];
  preventiveInterventions?: SerializedPreventiveIntervention[];
  deliveryRecords?: SerializedDeliveryRecord[];
  maternalPostnatalVisits?: SerializedMaternalPostnatalVisit[];
  birthEvent: {
    id: string;
    newbornOutcomes: ClinicNewbornOutcome[];
    birthReports: ClinicBirthReport[];
  } | null;
  correctionRequests: ClinicCorrectionRequestItem[];
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

interface NewbornDraft {
  key: number;
  existingOutcomeId: string;
  birthDate: string;
  birthTime: string;
  modeOfBirth: string;
  outcome: "LIVE_BIRTH" | "STILLBIRTH";
  provisionalName: string;
  sex: ChildSex;
}

interface ClinicPregnancyClientProps {
  pregnancyId: string;
  userRole: UserRole;
  clinicId: string;
  isDesignatedVerifier: boolean;
  initialCorrectEntryId?: string | null;
  initialRequestId?: string | null;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseOptionalInt(raw: string): number | null {
  const num = parseOptionalNumber(raw);
  return num !== null ? Math.trunc(num) : null;
}

function parseOptionalBool(raw: string): boolean | null {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function ClinicProvenancePills({
  origin,
  authorName,
  clinicName,
  verificationStatus,
  verifiedBy,
  verifiedAt,
}: {
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  verifiedAt?: string | null;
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
        ? `${en.pregnancy.provenance.verificationVerified} · ${en.clinicClinical.verifiedByPrefix} ${verifiedBy}${verifiedAt ? ` (${verifiedAt.slice(0, 10)})` : ""}`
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

export function ClinicPregnancyClient({
  pregnancyId,
  userRole,
  clinicId,
  isDesignatedVerifier,
  initialCorrectEntryId,
  initialRequestId,
}: ClinicPregnancyClientProps) {
  const canWrite = userRole === "HEALTHCARE_WORKER";

  const [data, setData] = useState<ClinicPregnancyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<403 | 500 | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add Booking Profile form
  const [showAddBooking, setShowAddBooking] = useState(false);
  const [addBookingDraft, setAddBookingDraft] = useState<BookingProfileDraft>(
    createEmptyBookingProfileDraft,
  );
  const [bookingSaving, setBookingSaving] = useState(false);
  const [showBookingHistory, setShowBookingHistory] = useState(false);

  // Add Dating form
  const [showAddDating, setShowAddDating] = useState(false);
  const [addLmp, setAddLmp] = useState("");
  const [addEdd, setAddEdd] = useState("");
  const [datingSaving, setDatingSaving] = useState(false);

  // Add ANC form (MOH216 clinical fields)
  const [showAddAnc, setShowAddAnc] = useState(false);
  const [ancContactNumber, setAncContactNumber] = useState(1);
  const [ancContactDate, setAncContactDate] = useState("");
  const [ancGestation, setAncGestation] = useState("");
  const [ancWeightKg, setAncWeightKg] = useState("");
  const [ancBpSys, setAncBpSys] = useState("");
  const [ancBpDia, setAncBpDia] = useState("");
  const [ancHb, setAncHb] = useState("");
  const [ancMuac, setAncMuac] = useState("");
  const [ancFundal, setAncFundal] = useState("");
  const [ancPresentation, setAncPresentation] = useState("");
  const [ancLie, setAncLie] = useState("");
  const [ancFhr, setAncFhr] = useState("");
  const [ancFetalMove, setAncFetalMove] = useState("");
  const [ancNextVisit, setAncNextVisit] = useState("");
  const [ancExpanded, setAncExpanded] = useState<ExpandedAncDraft>(
    createEmptyExpandedAncDraft,
  );
  const [ancSaving, setAncSaving] = useState(false);

  // Add Birth Report form
  const [showAddBirth, setShowAddBirth] = useState(false);
  const [birthPlace, setBirthPlace] = useState("");
  const [nextNewbornKey, setNextNewbornKey] = useState(2);
  const [newborns, setNewborns] = useState<NewbornDraft[]>([
    {
      key: 1,
      existingOutcomeId: "",
      birthDate: "",
      birthTime: "",
      modeOfBirth: "Vaginal delivery",
      outcome: "LIVE_BIRTH",
      provisionalName: "",
      sex: "UNSPECIFIED",
    },
  ]);
  const [birthSaving, setBirthSaving] = useState(false);

  // Collapsible history toggles
  const [showDatingHistory, setShowDatingHistory] = useState(false);
  const [showAncHistory, setShowAncHistory] = useState(false);
  const [showBirthHistory, setShowBirthHistory] = useState(false);

  // Verify busy tracker
  const [verifyingEntryId, setVerifyingEntryId] = useState<string | null>(null);
  const [phase2CorrectTarget, setPhase2CorrectTarget] = useState<{
    entryId: string;
    requestId: string | null;
  } | null>(null);

  // Active inline linked correction target
  const [correctingEntryId, setCorrectingEntryId] = useState<string | null>(
    null,
  );
  const [correctingType, setCorrectingType] = useState<
    | "MATERNAL_BOOKING_PROFILE"
    | "PREGNANCY_DATING"
    | "ANC_CONTACT"
    | "BIRTH_REPORT"
    | null
  >(null);
  const [linkedRequestId, setLinkedRequestId] = useState<string | null>(null);
  const [corrReason, setCorrReason] = useState("");
  const [corrSaving, setCorrSaving] = useState(false);

  // Correction fields (booking profile)
  const [corrBookingDraft, setCorrBookingDraft] = useState<BookingProfileDraft>(
    createEmptyBookingProfileDraft,
  );
  // Correction fields (dating)
  const [corrLmp, setCorrLmp] = useState("");
  const [corrEdd, setCorrEdd] = useState("");
  // Correction fields (ANC)
  const [corrAncNumber, setCorrAncNumber] = useState(1);
  const [corrAncDate, setCorrAncDate] = useState("");
  const [corrAncGestation, setCorrAncGestation] = useState("");
  const [corrAncWeight, setCorrAncWeight] = useState("");
  const [corrAncBpSys, setCorrAncBpSys] = useState("");
  const [corrAncBpDia, setCorrAncBpDia] = useState("");
  const [corrAncHb, setCorrAncHb] = useState("");
  const [corrAncMuac, setCorrAncMuac] = useState("");
  const [corrAncFundal, setCorrAncFundal] = useState("");
  const [corrAncPresentation, setCorrAncPresentation] = useState("");
  const [corrAncLie, setCorrAncLie] = useState("");
  const [corrAncFhr, setCorrAncFhr] = useState("");
  const [corrAncMove, setCorrAncMove] = useState("");
  const [corrAncNext, setCorrAncNext] = useState("");
  const [corrAncExpanded, setCorrAncExpanded] = useState<ExpandedAncDraft>(
    createEmptyExpandedAncDraft,
  );
  // Correction fields (birth report)
  const [corrBirthDate, setCorrBirthDate] = useState("");
  const [corrBirthTime, setCorrBirthTime] = useState("");
  const [corrBirthMode, setCorrBirthMode] = useState("");
  const [corrBirthOutcome, setCorrBirthOutcome] = useState<
    "LIVE_BIRTH" | "STILLBIRTH"
  >("LIVE_BIRTH");
  const [corrBirthPlace, setCorrBirthPlace] = useState("");

  const hasInitializedFromQueryRef = useRef(false);

  const openBookingCorrection = useCallback(
    (profile: SerializedMaternalBookingProfile, requestId?: string | null) => {
      setCorrectingEntryId(profile.entryId);
      setCorrectingType("MATERNAL_BOOKING_PROFILE");
      setLinkedRequestId(requestId ?? null);
      setCorrBookingDraft(bookingDraftFromProfile(profile));
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  const openDatingCorrection = useCallback(
    (entry: ClinicDatingEntry, requestId?: string | null) => {
      setCorrectingEntryId(entry.entryId);
      setCorrectingType("PREGNANCY_DATING");
      setLinkedRequestId(requestId ?? null);
      setCorrLmp(entry.lmpDate ?? "");
      setCorrEdd(entry.eddDate ?? "");
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  const openAncCorrection = useCallback(
    (entry: ClinicAncContact, requestId?: string | null) => {
      setCorrectingEntryId(entry.entryId);
      setCorrectingType("ANC_CONTACT");
      setLinkedRequestId(requestId ?? null);
      setCorrAncNumber(entry.contactNumber);
      setCorrAncDate(entry.contactDate);
      setCorrAncGestation(entry.recordedGestation ?? "");
      setCorrAncWeight(entry.weightKg !== null ? String(entry.weightKg) : "");
      setCorrAncBpSys(entry.bpSystolic !== null ? String(entry.bpSystolic) : "");
      setCorrAncBpDia(
        entry.bpDiastolic !== null ? String(entry.bpDiastolic) : "",
      );
      setCorrAncHb(entry.hbGDl !== null ? String(entry.hbGDl) : "");
      setCorrAncMuac(entry.muacCm !== null ? String(entry.muacCm) : "");
      setCorrAncFundal(
        entry.fundalHeightCm !== null ? String(entry.fundalHeightCm) : "",
      );
      setCorrAncPresentation(entry.presentation ?? "");
      setCorrAncLie(entry.lie ?? "");
      setCorrAncFhr(
        entry.fetalHeartRate !== null ? String(entry.fetalHeartRate) : "",
      );
      setCorrAncMove(
        entry.fetalMovement === true
          ? "true"
          : entry.fetalMovement === false
            ? "false"
            : "",
      );
      setCorrAncNext(entry.nextVisitDate ?? "");
      setCorrAncExpanded(expandedAncDraftFromEntry(entry));
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  const openBirthCorrection = useCallback(
    (entry: ClinicBirthReport, requestId?: string | null) => {
      setCorrectingEntryId(entry.entryId);
      setCorrectingType("BIRTH_REPORT");
      setLinkedRequestId(requestId ?? null);
      setCorrBirthDate(entry.birthDate);
      setCorrBirthTime(entry.birthTime ?? "");
      setCorrBirthMode(entry.modeOfBirth);
      setCorrBirthOutcome(entry.outcome);
      setCorrBirthPlace(entry.placeOfBirth);
      setCorrReason("");
      setActionError(null);
    },
    [],
  );

  async function loadRecord() {
    setLoading(true);
    setErrorStatus(null);
    try {
      const response = await fetch(`/api/clinic/pregnancies/${pregnancyId}`, {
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
        .catch(() => null)) as { data?: ClinicPregnancyData } | null;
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
        const response = await fetch(`/api/clinic/pregnancies/${pregnancyId}`, {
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
          .catch(() => null)) as { data?: ClinicPregnancyData } | null;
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
          const bookingMatch = (fetched.maternalBookingProfiles ?? []).find(
            (b) => b.entryId === initialCorrectEntryId,
          );
          if (bookingMatch) {
            openBookingCorrection(bookingMatch, initialRequestId);
          } else {
            const datingMatch = fetched.datingEntries.find(
              (d) => d.entryId === initialCorrectEntryId,
            );
            if (datingMatch) {
              openDatingCorrection(datingMatch, initialRequestId);
            } else {
              const ancMatch = fetched.ancContacts.find(
                (a) => a.entryId === initialCorrectEntryId,
              );
              if (ancMatch) {
                openAncCorrection(ancMatch, initialRequestId);
              } else {
                const birthMatch = fetched.birthEvent?.birthReports.find(
                  (b) => b.entryId === initialCorrectEntryId,
                );
                if (birthMatch) {
                  openBirthCorrection(birthMatch, initialRequestId);
                } else {
                  const phase2Match =
                    (fetched.antenatalInvestigations ?? []).some(
                      (i) => i.entryId === initialCorrectEntryId,
                    ) ||
                    (fetched.opocusFindings ?? []).some(
                      (o) => o.entryId === initialCorrectEntryId,
                    ) ||
                    (fetched.preventiveInterventions ?? []).some(
                      (p) => p.entryId === initialCorrectEntryId,
                    ) ||
                    (fetched.deliveryRecords ?? []).some(
                      (d) => d.entryId === initialCorrectEntryId,
                    ) ||
                    (fetched.maternalPostnatalVisits ?? []).some(
                      (v) => v.entryId === initialCorrectEntryId,
                    );
                  if (
                    phase2Match ||
                    fetched.correctionRequests.some(
                      (r) =>
                        r.targetEntryId === initialCorrectEntryId &&
                        r.targetRecordType === "SEROLOGY_FOLLOWUP",
                    )
                  ) {
                    setPhase2CorrectTarget({
                      entryId: initialCorrectEntryId,
                      requestId: initialRequestId ?? null,
                    });
                  }
                }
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
    pregnancyId,
    canWrite,
    initialCorrectEntryId,
    initialRequestId,
    openBookingCorrection,
    openDatingCorrection,
    openAncCorrection,
    openBirthCorrection,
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

  async function handleAddBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (bookingSaving) return;
    setBookingSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "MATERNAL_BOOKING_PROFILE",
          pregnancyId,
          ...serializeBookingProfileDraft(addBookingDraft),
        }),
      });
      if (response.ok) {
        setShowAddBooking(false);
        setAddBookingDraft(createEmptyBookingProfileDraft());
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
      setBookingSaving(false);
    }
  }

  async function handleAddDating(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (datingSaving) return;
    setDatingSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "PREGNANCY_DATING",
          pregnancyId,
          lmpDate: addLmp.trim().length > 0 ? addLmp.trim() : null,
          eddDate: addEdd.trim().length > 0 ? addEdd.trim() : null,
        }),
      });
      if (response.ok) {
        setShowAddDating(false);
        setAddLmp("");
        setAddEdd("");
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
      setDatingSaving(false);
    }
  }

  async function handleAddAnc(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ancSaving) return;
    setAncSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "ANC_CONTACT",
          pregnancyId,
          contactNumber: ancContactNumber,
          contactDate: ancContactDate.trim(),
          recordedGestation:
            ancGestation.trim().length > 0 ? ancGestation.trim() : null,
          weightKg: parseOptionalNumber(ancWeightKg),
          bpSystolic: parseOptionalInt(ancBpSys),
          bpDiastolic: parseOptionalInt(ancBpDia),
          hbGDl: parseOptionalNumber(ancHb),
          muacCm: parseOptionalNumber(ancMuac),
          fundalHeightCm: parseOptionalNumber(ancFundal),
          presentation:
            ancPresentation.trim().length > 0 ? ancPresentation.trim() : null,
          lie: ancLie.trim().length > 0 ? ancLie.trim() : null,
          fetalHeartRate: parseOptionalInt(ancFhr),
          fetalMovement: parseOptionalBool(ancFetalMove),
          nextVisitDate:
            ancNextVisit.trim().length > 0 ? ancNextVisit.trim() : null,
          ...serializeExpandedAncDraft(ancExpanded),
        }),
      });
      if (response.ok) {
        setShowAddAnc(false);
        setAncContactDate("");
        setAncGestation("");
        setAncWeightKg("");
        setAncBpSys("");
        setAncBpDia("");
        setAncHb("");
        setAncMuac("");
        setAncFundal("");
        setAncPresentation("");
        setAncLie("");
        setAncFhr("");
        setAncFetalMove("");
        setAncNextVisit("");
        setAncExpanded(createEmptyExpandedAncDraft());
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
      setAncSaving(false);
    }
  }

  async function handleAddBirth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (birthSaving) return;
    setBirthSaving(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch("/api/clinic/entries", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          recordType: "BIRTH_REPORT",
          pregnancyId,
          placeOfBirth: birthPlace.trim(),
          newborns: newborns.map((n) => ({
            ...(n.existingOutcomeId
              ? { existingOutcomeId: n.existingOutcomeId }
              : {}),
            birthDate: n.birthDate.trim(),
            birthTime: n.birthTime.trim().length > 0 ? n.birthTime.trim() : null,
            modeOfBirth: n.modeOfBirth.trim(),
            outcome: n.outcome,
            provisionalName:
              n.provisionalName.trim().length > 0
                ? n.provisionalName.trim()
                : null,
            sex: n.sex,
          })),
        }),
      });
      if (response.ok) {
        setShowAddBirth(false);
        setBirthPlace("");
        setNewborns([
          {
            key: nextNewbornKey,
            existingOutcomeId: "",
            birthDate: "",
            birthTime: "",
            modeOfBirth: "Vaginal delivery",
            outcome: "LIVE_BIRTH",
            provisionalName: "",
            sex: "UNSPECIFIED",
          },
        ]);
        setNextNewbornKey((k) => k + 1);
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
      setBirthSaving(false);
    }
  }

  async function handleCorrectionSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!correctingEntryId || !correctingType || corrSaving) return;
    setCorrSaving(true);
    setActionError(null);
    setStatusNotice(null);

    let payload: Record<string, unknown>;
    if (correctingType === "MATERNAL_BOOKING_PROFILE") {
      payload = serializeBookingProfileDraft(corrBookingDraft);
    } else if (correctingType === "PREGNANCY_DATING") {
      payload = {
        lmpDate: corrLmp.trim().length > 0 ? corrLmp.trim() : null,
        eddDate: corrEdd.trim().length > 0 ? corrEdd.trim() : null,
      };
    } else if (correctingType === "ANC_CONTACT") {
      payload = {
        contactNumber: corrAncNumber,
        contactDate: corrAncDate.trim(),
        recordedGestation:
          corrAncGestation.trim().length > 0 ? corrAncGestation.trim() : null,
        weightKg: parseOptionalNumber(corrAncWeight),
        bpSystolic: parseOptionalInt(corrAncBpSys),
        bpDiastolic: parseOptionalInt(corrAncBpDia),
        hbGDl: parseOptionalNumber(corrAncHb),
        muacCm: parseOptionalNumber(corrAncMuac),
        fundalHeightCm: parseOptionalNumber(corrAncFundal),
        presentation:
          corrAncPresentation.trim().length > 0
            ? corrAncPresentation.trim()
            : null,
        lie: corrAncLie.trim().length > 0 ? corrAncLie.trim() : null,
        fetalHeartRate: parseOptionalInt(corrAncFhr),
        fetalMovement: parseOptionalBool(corrAncMove),
        nextVisitDate:
          corrAncNext.trim().length > 0 ? corrAncNext.trim() : null,
        ...serializeExpandedAncDraft(corrAncExpanded),
      };
    } else {
      payload = {
        birthDate: corrBirthDate.trim(),
        birthTime:
          corrBirthTime.trim().length > 0 ? corrBirthTime.trim() : null,
        modeOfBirth: corrBirthMode.trim(),
        outcome: corrBirthOutcome,
        placeOfBirth: corrBirthPlace.trim(),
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

  const isActive = data.pregnancy.currentState === "ACTIVE";
  const bookingProfiles = data.maternalBookingProfiles ?? [];
  const antenatalInvestigations = data.antenatalInvestigations ?? [];
  const opocusFindings = data.opocusFindings ?? [];
  const preventiveInterventions = data.preventiveInterventions ?? [];
  const deliveryRecords = data.deliveryRecords ?? [];
  const maternalPostnatalVisits = data.maternalPostnatalVisits ?? [];
  const allPredecessors = new Set<string>([
    ...bookingProfiles.flatMap((b) =>
      b.predecessorEntryId ? [b.predecessorEntryId] : [],
    ),
    ...data.datingEntries.flatMap((d) =>
      d.predecessorEntryId ? [d.predecessorEntryId] : [],
    ),
    ...data.ancContacts.flatMap((a) =>
      a.predecessorEntryId ? [a.predecessorEntryId] : [],
    ),
    ...antenatalInvestigations.flatMap((i) =>
      i.predecessorEntryId ? [i.predecessorEntryId] : [],
    ),
    ...opocusFindings.flatMap((o) =>
      o.predecessorEntryId ? [o.predecessorEntryId] : [],
    ),
    ...preventiveInterventions.flatMap((p) =>
      p.predecessorEntryId ? [p.predecessorEntryId] : [],
    ),
    ...deliveryRecords.flatMap((d) =>
      d.predecessorEntryId ? [d.predecessorEntryId] : [],
    ),
    ...maternalPostnatalVisits.flatMap((v) =>
      v.predecessorEntryId ? [v.predecessorEntryId] : [],
    ),
    ...(data.birthEvent?.birthReports ?? []).flatMap((b) =>
      b.predecessorEntryId ? [b.predecessorEntryId] : [],
    ),
  ]);

  const currentBookingProfile =
    bookingProfiles.find((b) => b.isCurrent) ?? null;
  const historyBookingProfiles = bookingProfiles.filter((b) => !b.isCurrent);
  const currentDating = data.datingEntries.filter((d) => d.isCurrent);
  const historyDating = data.datingEntries.filter((d) => !d.isCurrent);
  const currentAnc = data.ancContacts.filter((a) => a.isCurrent);
  const historyAnc = data.ancContacts.filter((a) => !a.isCurrent);

  const basisLmpDate =
    data.gestationalEstimate?.basisLmpDate ??
    currentDating.find((d) => d.origin === "CLINIC_RECORDED" && d.lmpDate)
      ?.lmpDate ??
    currentDating.find((d) => d.lmpDate)?.lmpDate ??
    null;

  const maternalWeightPoints = buildMaternalWeightPlotPoints({
    bookingProfiles,
    ancContacts: data.ancContacts,
    basisLmpDate,
    bookingLabel: en.clinicClinical.maternalWeightPlot.bookingSourceLabel,
    contactPrefix: en.pregnancy.detail.contactPrefix,
  });
  const currentBirthReports = (data.birthEvent?.birthReports ?? []).filter(
    (b) => b.isCurrent,
  );
  const historyBirthReports = (data.birthEvent?.birthReports ?? []).filter(
    (b) => !b.isCurrent,
  );
  const openRequests = data.correctionRequests.filter(
    (req) => req.status === "OPEN",
  );
  const outcomesById = new Map(
    (data.birthEvent?.newbornOutcomes ?? []).map((o) => [o.id, o.label]),
  );

  function canCorrectEntry(entry: {
    entryId: string;
    isCurrent: boolean;
    origin: RecordOrigin;
    creatingClinicId: string | null;
  }): boolean {
    if (!canWrite || !entry.isCurrent || allPredecessors.has(entry.entryId)) {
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
    origin: RecordOrigin;
    creatingClinicId: string | null;
    verificationStatus: VerificationStatus;
  }): boolean {
    return (
      canWrite &&
      isDesignatedVerifier &&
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

      {/* Mother Summary & Gestational Estimate */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-purple)]">
              {en.clinicClinical.motherSummaryHeading}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
              {data.mother.fullName}
            </h1>
          </div>
          <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
            {en.pregnancy.states[data.pregnancy.currentState]}
          </span>
        </div>

        <dl className="mt-4 grid gap-3 rounded-2xl bg-[var(--surface-lilac)]/60 p-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="font-semibold text-[var(--text-muted)]">
              {en.clinicClinical.dobLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {data.mother.dateOfBirth}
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
        </dl>

        {data.obstetricSummary ? (
          <div className="mt-4 rounded-2xl border border-[#230A49]/10 bg-white p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[var(--brand-plum)]">
                {en.obstetric.heading}
              </span>
              <span className="font-semibold text-[var(--text-charcoal)]">
                {en.obstetric.gravidaLabel}:{" "}
                {data.obstetricSummary.gravida ?? en.obstetric.notRecorded} ·{" "}
                {en.obstetric.parityLabel}:{" "}
                {data.obstetricSummary.parity ?? en.obstetric.notRecorded}
              </span>
            </div>
            <p className="mt-1.5 text-[var(--text-muted)]">
              {data.obstetricSummary.origin === "CLINIC_RECORDED"
                ? `${en.pregnancy.provenance.sourceClinic}${data.obstetricSummary.clinicName ? ` · ${data.obstetricSummary.clinicName}` : ""}`
                : en.pregnancy.provenance.sourceMother}{" "}
              · {en.pregnancy.provenance.authorPrefix}:{" "}
              {data.obstetricSummary.authorName}
            </p>
          </div>
        ) : null}

        {isActive && data.gestationalEstimate ? (
          <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] p-4">
            <p className="text-xl font-extrabold text-[var(--brand-plum)]">
              {en.pregnancy.estimate.weekPrefix}{" "}
              {data.gestationalEstimate.weeks}{" "}
              <span className="text-sm font-semibold text-[var(--brand-royal)]">
                {en.pregnancy.estimate.estimateTag}
              </span>
            </p>
            <p className="mt-0.5 text-xs font-semibold text-[var(--brand-plum)]">
              {data.gestationalEstimate.basisSource === "CLINIC_RECORDED"
                ? en.pregnancy.estimate.basisClinic
                : en.pregnancy.estimate.basisMother}
              {data.gestationalEstimate.clinicName
                ? ` · ${data.gestationalEstimate.clinicName}`
                : ""}
            </p>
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

      {/* Open Correction Requests Banner */}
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
                      const bpMatch = bookingProfiles.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (bpMatch) {
                        openBookingCorrection(bpMatch, req.id);
                        return;
                      }
                      const d = data.datingEntries.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (d) {
                        openDatingCorrection(d, req.id);
                        return;
                      }
                      const a = data.ancContacts.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (a) {
                        openAncCorrection(a, req.id);
                        return;
                      }
                      const b = data.birthEvent?.birthReports.find(
                        (x) => x.entryId === req.targetEntryId,
                      );
                      if (b) {
                        openBirthCorrection(b, req.id);
                        return;
                      }
                      if (
                        antenatalInvestigations.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        opocusFindings.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        preventiveInterventions.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        deliveryRecords.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        maternalPostnatalVisits.some(
                          (x) => x.entryId === req.targetEntryId,
                        ) ||
                        req.targetRecordType === "SEROLOGY_FOLLOWUP"
                      ) {
                        setPhase2CorrectTarget({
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

      {/* Maternal Booking Profile & 1st-Visit Exam Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.clinicClinical.bookingProfile.heading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {en.clinicClinical.bookingProfile.subtitle}
            </p>
          </div>
          {canWrite && isActive && !showAddBooking ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setAddBookingDraft(createEmptyBookingProfileDraft());
                setShowAddBooking(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.bookingProfile.addButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && isActive && showAddBooking ? (
          <MaternalBookingProfileForm
            idPrefix="clinic-bp-add"
            draft={addBookingDraft}
            onChange={setAddBookingDraft}
            saving={bookingSaving}
            submitLabel={en.clinicClinical.bookingProfile.saveButton}
            savingLabel={en.clinicClinical.bookingProfile.savingButton}
            onSubmit={handleAddBooking}
            onCancel={() => setShowAddBooking(false)}
          />
        ) : null}

        {currentBookingProfile ? (
          <div className="mt-4 space-y-3">
            <MaternalBookingProfileSummaryCard
              profile={currentBookingProfile}
              mode="clinic"
              canCorrect={canCorrectEntry(currentBookingProfile)}
              canVerify={canVerifyEntry(currentBookingProfile)}
              verifying={verifyingEntryId === currentBookingProfile.entryId}
              onStartCorrect={() =>
                openBookingCorrection(currentBookingProfile)
              }
              onVerify={() => void handleVerify(currentBookingProfile.entryId)}
            />

            {canWrite &&
            correctingEntryId === currentBookingProfile.entryId &&
            correctingType === "MATERNAL_BOOKING_PROFILE" ? (
              <MaternalBookingProfileForm
                idPrefix={`clinic-bp-corr-${currentBookingProfile.entryId}`}
                draft={corrBookingDraft}
                onChange={setCorrBookingDraft}
                saving={corrSaving}
                submitLabel={en.clinicClinical.saveCorrectionButton}
                savingLabel={en.clinicClinical.savingCorrectionButton}
                onSubmit={handleCorrectionSubmit}
                onCancel={() => {
                  setCorrectingEntryId(null);
                  setCorrectingType(null);
                  setLinkedRequestId(null);
                }}
                isCorrection
                correctionReason={corrReason}
                onCorrectionReasonChange={setCorrReason}
              />
            ) : null}
          </div>
        ) : (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {en.clinicClinical.bookingProfile.emptyClinic}
          </p>
        )}

        {historyBookingProfiles.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowBookingHistory((p) => !p)}
              aria-expanded={showBookingHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showBookingHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} (
                {historyBookingProfiles.length})
              </span>
            </button>
            {showBookingHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyBookingProfiles.map((profile) => (
                  <MaternalBookingProfileSummaryCard
                    key={profile.entryId}
                    profile={profile}
                    mode="clinic"
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Maternal Weight Progression Plot */}
      <MaternalWeightPlot points={maternalWeightPoints} />

      {/* Pregnancy Dating Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.pregnancy.detail.datingHeading}
          </h2>
          {canWrite && isActive && !showAddDating ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddDating(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.addDatingButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && isActive && showAddDating ? (
          <form
            onSubmit={handleAddDating}
            noValidate
            className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="clinic-dating-lmp"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.pregnancy.detail.lmpLabel}
                </label>
                <input
                  id="clinic-dating-lmp"
                  type="date"
                  value={addLmp}
                  onChange={(e) => setAddLmp(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="clinic-dating-edd"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.pregnancy.detail.eddLabel}
                </label>
                <input
                  id="clinic-dating-edd"
                  type="date"
                  value={addEdd}
                  onChange={(e) => setAddEdd(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={datingSaving}
                className="mh-btn-primary text-xs"
              >
                {datingSaving
                  ? en.clinicClinical.savingEntryButton
                  : en.clinicClinical.saveEntryButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddDating(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4 space-y-3.5">
          {currentDating.map((entry) => {
            const isCorrecting =
              correctingEntryId === entry.entryId &&
              correctingType === "PREGNANCY_DATING";
            return (
              <article
                key={entry.entryId}
                className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
              >
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold text-[var(--text-muted)]">
                      {en.pregnancy.detail.lmpLabel}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                      {entry.lmpDate ?? en.clinicClinical.notRecorded}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-[var(--text-muted)]">
                      {en.pregnancy.detail.eddLabel}
                    </dt>
                    <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                      {entry.eddDate ?? en.clinicClinical.notRecorded}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3">
                  <ClinicProvenancePills
                    origin={entry.origin}
                    authorName={entry.authorName}
                    clinicName={entry.clinicName}
                    verificationStatus={entry.verificationStatus}
                    verifiedBy={entry.verifiedBy}
                    verifiedAt={entry.verifiedAt}
                  />
                </div>

                {entry.correctionReason ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    <strong className="text-[var(--brand-plum)]">
                      {en.pregnancy.detail.reasonPrefix}
                    </strong>{" "}
                    {entry.correctionReason}
                  </p>
                ) : null}

                {canWrite && !isCorrecting ? (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {canCorrectEntry(entry) ? (
                      <button
                        type="button"
                        onClick={() => openDatingCorrection(entry)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                      >
                        <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{en.clinicClinical.correctButton}</span>
                      </button>
                    ) : null}
                    {canVerifyEntry(entry) ? (
                      <button
                        type="button"
                        disabled={verifyingEntryId === entry.entryId}
                        onClick={() => void handleVerify(entry.entryId)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {verifyingEntryId === entry.entryId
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
                          htmlFor={`corr-lmp-${entry.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.lmpLabel}
                        </label>
                        <input
                          id={`corr-lmp-${entry.entryId}`}
                          type="date"
                          value={corrLmp}
                          onChange={(e) => setCorrLmp(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`corr-edd-${entry.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.eddLabel}
                        </label>
                        <input
                          id={`corr-edd-${entry.entryId}`}
                          type="date"
                          value={corrEdd}
                          onChange={(e) => setCorrEdd(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                    </div>
                    <div>
                      <label
                        htmlFor={`corr-reason-${entry.entryId}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.clinicClinical.correctionReasonLabel}
                      </label>
                      <input
                        id={`corr-reason-${entry.entryId}`}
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

        {historyDating.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowDatingHistory((p) => !p)}
              aria-expanded={showDatingHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showDatingHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} ({historyDating.length})
              </span>
            </button>
            {showDatingHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyDating.map((entry) => (
                  <div
                    key={entry.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/60 p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[var(--brand-plum)]">
                      {en.journey.lmpLabel}:{" "}
                      {entry.lmpDate ?? en.clinicClinical.notRecorded} ·{" "}
                      {en.journey.eddLabel}:{" "}
                      {entry.eddDate ?? en.clinicClinical.notRecorded}
                    </p>
                    <div className="mt-2">
                      <ClinicProvenancePills
                        origin={entry.origin}
                        authorName={entry.authorName}
                        clinicName={entry.clinicName}
                        verificationStatus={entry.verificationStatus}
                        verifiedBy={entry.verifiedBy}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* ANC Contacts (11 MOH216 Clinical Fields, Zero Threshold Flags) */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.pregnancy.detail.ancHeading}
          </h2>
          {canWrite && isActive && !showAddAnc ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddAnc(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.addAncButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && isActive && showAddAnc ? (
          <form
            onSubmit={handleAddAnc}
            noValidate
            className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="c-anc-num"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.contactNumber}
                </label>
                <select
                  id="c-anc-num"
                  value={ancContactNumber}
                  onChange={(e) => setAncContactNumber(Number(e.target.value))}
                  className="mh-input mt-1"
                >
                  {ANC_CONTACT_NUMBERS.map((n) => (
                    <option key={n} value={n}>
                      {en.pregnancy.detail.contactPrefix} {n}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="c-anc-date"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.contactDate}
                </label>
                <input
                  id="c-anc-date"
                  type="date"
                  required
                  value={ancContactDate}
                  onChange={(e) => setAncContactDate(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-gest"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.recordedGestation}
                </label>
                <input
                  id="c-anc-gest"
                  type="text"
                  value={ancGestation}
                  onChange={(e) => setAncGestation(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-wt"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.weightKg}
                </label>
                <input
                  id="c-anc-wt"
                  type="number"
                  step="0.1"
                  value={ancWeightKg}
                  onChange={(e) => setAncWeightKg(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-bpsys"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.bpSystolic}
                </label>
                <input
                  id="c-anc-bpsys"
                  type="number"
                  value={ancBpSys}
                  onChange={(e) => setAncBpSys(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-bpdia"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.bpDiastolic}
                </label>
                <input
                  id="c-anc-bpdia"
                  type="number"
                  value={ancBpDia}
                  onChange={(e) => setAncBpDia(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-hb"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.hbGDl}
                </label>
                <input
                  id="c-anc-hb"
                  type="number"
                  step="0.1"
                  value={ancHb}
                  onChange={(e) => setAncHb(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-muac"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.muacCm}
                </label>
                <input
                  id="c-anc-muac"
                  type="number"
                  step="0.1"
                  value={ancMuac}
                  onChange={(e) => setAncMuac(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-fh"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.fundalHeightCm}
                </label>
                <input
                  id="c-anc-fh"
                  type="number"
                  step="0.1"
                  value={ancFundal}
                  onChange={(e) => setAncFundal(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-pres"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.presentation}
                </label>
                <input
                  id="c-anc-pres"
                  type="text"
                  value={ancPresentation}
                  onChange={(e) => setAncPresentation(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-lie"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.lie}
                </label>
                <input
                  id="c-anc-lie"
                  type="text"
                  value={ancLie}
                  onChange={(e) => setAncLie(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-fhr"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.fetalHeartRate}
                </label>
                <input
                  id="c-anc-fhr"
                  type="number"
                  value={ancFhr}
                  onChange={(e) => setAncFhr(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="c-anc-move"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.fetalMovement}
                </label>
                <select
                  id="c-anc-move"
                  value={ancFetalMove}
                  onChange={(e) => setAncFetalMove(e.target.value)}
                  className="mh-input mt-1"
                >
                  <option value="">
                    {en.clinicClinical.ancFields.fetalMovementUnset}
                  </option>
                  <option value="true">
                    {en.clinicClinical.ancFields.fetalMovementFelt}
                  </option>
                  <option value="false">
                    {en.clinicClinical.ancFields.fetalMovementNotFelt}
                  </option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="c-anc-next"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicClinical.ancFields.nextVisitDate}
                </label>
                <input
                  id="c-anc-next"
                  type="date"
                  value={ancNextVisit}
                  onChange={(e) => setAncNextVisit(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            <ClinicAncExpandedFields
              idPrefix="c-anc-add"
              draft={ancExpanded}
              onChange={setAncExpanded}
            />
            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={ancSaving}
                className="mh-btn-primary text-xs"
              >
                {ancSaving
                  ? en.clinicClinical.savingEntryButton
                  : en.clinicClinical.saveEntryButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddAnc(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {currentAnc.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {en.pregnancy.detail.ancEmptyTitle}
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {currentAnc.map((contact) => {
              const isCorrecting =
                correctingEntryId === contact.entryId &&
                correctingType === "ANC_CONTACT";
              const m = en.pregnancy.detail.measurements;
              const nr = en.clinicClinical.notRecorded;

              return (
                <article
                  key={contact.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.contactPrefix}{" "}
                      {contact.contactNumber}
                    </h3>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {contact.contactDate}
                    </span>
                  </div>

                  {contact.origin === "CLINIC_RECORDED" ? (
                    <dl className="mt-3 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-[var(--text-muted)]">{m.gestation}</dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.recordedGestation ?? nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">{m.weight}</dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.weightKg !== null
                            ? `${contact.weightKg} kg`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.bloodPressure}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.bpSystolic !== null ||
                          contact.bpDiastolic !== null
                            ? `${contact.bpSystolic ?? "—"} / ${contact.bpDiastolic ?? "—"} mmHg`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.haemoglobin}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.hbGDl !== null
                            ? `${contact.hbGDl} g/dL`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">{m.muac}</dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.muacCm !== null
                            ? `${contact.muacCm} cm`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.fundalHeight}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.fundalHeightCm !== null
                            ? `${contact.fundalHeightCm} cm`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.presentation}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.presentation ?? nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">{m.lie}</dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.lie ?? nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.fetalHeartRate}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.fetalHeartRate !== null
                            ? `${contact.fetalHeartRate} bpm`
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {m.fetalMovement}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.fetalMovement === true
                            ? m.yes
                            : contact.fetalMovement === false
                              ? m.no
                              : nr}
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="text-[var(--text-muted)]">
                          {en.pregnancy.detail.nextVisitDateLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {contact.nextVisitDate ?? nr}
                        </dd>
                      </div>
                      {contact.pallorPresent !== null ? (
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {m.pallor}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {contact.pallorPresent
                              ? m.pallorPresent
                              : m.pallorAbsent}
                          </dd>
                        </div>
                      ) : null}
                      {contact.urinalysisDone !== null ? (
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {m.urinalysis}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {contact.urinalysisDone
                              ? m.urinalysisDone
                              : m.urinalysisNotDone}
                          </dd>
                        </div>
                      ) : null}
                      {contact.urinalysisFindings &&
                      contact.urinalysisFindings.length > 0 ? (
                        <div className="col-span-2">
                          <dt className="text-[var(--text-muted)]">
                            {m.urinalysisFindings}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {contact.urinalysisFindings
                              .map((code) => URINALYSIS_FINDING_LABELS[code])
                              .join(", ")}
                          </dd>
                        </div>
                      ) : null}
                      {contact.opocusDone !== null ? (
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {m.opocus}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {contact.opocusDone
                              ? m.opocusDone
                              : m.opocusNotDone}
                          </dd>
                        </div>
                      ) : null}
                      {contact.phq2Score !== null ? (
                        <div>
                          <dt className="text-[var(--text-muted)]">
                            {m.phq2Score}
                          </dt>
                          <dd className="font-semibold text-[var(--text-charcoal)]">
                            {contact.phq2Score} / 6
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : contact.nextVisitDate ? (
                    <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                      {en.pregnancy.detail.nextVisitDateLabel}:{" "}
                      <strong className="text-[var(--text-charcoal)]">
                        {contact.nextVisitDate}
                      </strong>
                    </p>
                  ) : null}

                  {contact.origin === "CLINIC_RECORDED" &&
                  contact.phq2Score !== null &&
                  contact.phq2Score >= 3 ? (
                    <p className="mt-2 rounded-xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] px-3 py-1.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {m.phq2ReferralPrompt}
                    </p>
                  ) : null}

                  {contact.origin === "CLINIC_RECORDED" &&
                  (contact.dangerSigns ||
                    contact.clinicalNotes ||
                    contact.referralNotes) ? (
                    <div className="mt-2.5 space-y-1.5 rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/30 p-3 text-xs">
                      {contact.dangerSigns ? (
                        <div>
                          <p className="font-bold text-[var(--brand-plum)]">
                            {m.dangerSignsHeading}
                          </p>
                          {DANGER_SIGN_CODES.filter(
                            (code) => contact.dangerSigns?.[code] === "PRESENT",
                          ).length > 0 ? (
                            <p className="mt-0.5 text-[var(--text-charcoal)]">
                              <strong className="text-[var(--brand-plum)]">
                                {
                                  en.clinicClinical.ancFields.dangerSignStates
                                    .PRESENT
                                }
                                :
                              </strong>{" "}
                              {DANGER_SIGN_CODES.filter(
                                (code) =>
                                  contact.dangerSigns?.[code] === "PRESENT",
                              )
                                .map((code) => DANGER_SIGN_LABELS[code])
                                .join(", ")}
                            </p>
                          ) : null}
                          {DANGER_SIGN_CODES.filter(
                            (code) => contact.dangerSigns?.[code] === "ABSENT",
                          ).length > 0 ? (
                            <p className="mt-0.5 text-[var(--text-muted)]">
                              <strong>
                                {
                                  en.clinicClinical.ancFields.dangerSignStates
                                    .ABSENT
                                }
                                :
                              </strong>{" "}
                              {DANGER_SIGN_CODES.filter(
                                (code) =>
                                  contact.dangerSigns?.[code] === "ABSENT",
                              )
                                .map((code) => DANGER_SIGN_LABELS[code])
                                .join(", ")}
                            </p>
                          ) : null}
                          {contact.dangerSignsAction ? (
                            <p className="mt-0.5 text-[var(--text-charcoal)]">
                              <strong className="text-[var(--brand-plum)]">
                                {m.dangerSignsAction}:
                              </strong>{" "}
                              {contact.dangerSignsAction}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                      {contact.clinicalNotes ? (
                        <p className="text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {m.clinicalNotes}:
                          </strong>{" "}
                          {contact.clinicalNotes}
                        </p>
                      ) : null}
                      {contact.referralNotes ? (
                        <p className="text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {m.referralNotes}:
                          </strong>{" "}
                          {contact.referralNotes}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-3">
                    <ClinicProvenancePills
                      origin={contact.origin}
                      authorName={contact.authorName}
                      clinicName={contact.clinicName}
                      verificationStatus={contact.verificationStatus}
                      verifiedBy={contact.verifiedBy}
                      verifiedAt={contact.verifiedAt}
                    />
                  </div>

                  {contact.correctionReason ? (
                    <p className="mt-2 text-xs text-[var(--text-muted)]">
                      <strong className="text-[var(--brand-plum)]">
                        {en.pregnancy.detail.reasonPrefix}
                      </strong>{" "}
                      {contact.correctionReason}
                    </p>
                  ) : null}

                  {canWrite && !isCorrecting ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canCorrectEntry(contact) ? (
                        <button
                          type="button"
                          onClick={() => openAncCorrection(contact)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                        >
                          <PencilLine
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{en.clinicClinical.correctButton}</span>
                        </button>
                      ) : null}
                      {canVerifyEntry(contact) ? (
                        <button
                          type="button"
                          disabled={verifyingEntryId === contact.entryId}
                          onClick={() => void handleVerify(contact.entryId)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>
                            {verifyingEntryId === contact.entryId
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
                      <div className="grid gap-3 sm:grid-cols-3">
                        <div>
                          <label
                            htmlFor={`ca-num-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.contactNumber}
                          </label>
                          <select
                            id={`ca-num-${contact.entryId}`}
                            value={corrAncNumber}
                            onChange={(e) =>
                              setCorrAncNumber(Number(e.target.value))
                            }
                            className="mh-input mt-1"
                          >
                            {ANC_CONTACT_NUMBERS.map((n) => (
                              <option key={n} value={n}>
                                {en.pregnancy.detail.contactPrefix} {n}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-date-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.contactDate}
                          </label>
                          <input
                            id={`ca-date-${contact.entryId}`}
                            type="date"
                            required
                            value={corrAncDate}
                            onChange={(e) => setCorrAncDate(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-gest-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.recordedGestation}
                          </label>
                          <input
                            id={`ca-gest-${contact.entryId}`}
                            type="text"
                            value={corrAncGestation}
                            onChange={(e) =>
                              setCorrAncGestation(e.target.value)
                            }
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-wt-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.weightKg}
                          </label>
                          <input
                            id={`ca-wt-${contact.entryId}`}
                            type="number"
                            step="0.1"
                            value={corrAncWeight}
                            onChange={(e) => setCorrAncWeight(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-sys-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.bpSystolic}
                          </label>
                          <input
                            id={`ca-sys-${contact.entryId}`}
                            type="number"
                            value={corrAncBpSys}
                            onChange={(e) => setCorrAncBpSys(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-dia-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.bpDiastolic}
                          </label>
                          <input
                            id={`ca-dia-${contact.entryId}`}
                            type="number"
                            value={corrAncBpDia}
                            onChange={(e) => setCorrAncBpDia(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-hb-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.hbGDl}
                          </label>
                          <input
                            id={`ca-hb-${contact.entryId}`}
                            type="number"
                            step="0.1"
                            value={corrAncHb}
                            onChange={(e) => setCorrAncHb(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-muac-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.muacCm}
                          </label>
                          <input
                            id={`ca-muac-${contact.entryId}`}
                            type="number"
                            step="0.1"
                            value={corrAncMuac}
                            onChange={(e) => setCorrAncMuac(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-fh-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.fundalHeightCm}
                          </label>
                          <input
                            id={`ca-fh-${contact.entryId}`}
                            type="number"
                            step="0.1"
                            value={corrAncFundal}
                            onChange={(e) => setCorrAncFundal(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-pres-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.presentation}
                          </label>
                          <input
                            id={`ca-pres-${contact.entryId}`}
                            type="text"
                            value={corrAncPresentation}
                            onChange={(e) =>
                              setCorrAncPresentation(e.target.value)
                            }
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-lie-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.lie}
                          </label>
                          <input
                            id={`ca-lie-${contact.entryId}`}
                            type="text"
                            value={corrAncLie}
                            onChange={(e) => setCorrAncLie(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-fhr-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.fetalHeartRate}
                          </label>
                          <input
                            id={`ca-fhr-${contact.entryId}`}
                            type="number"
                            value={corrAncFhr}
                            onChange={(e) => setCorrAncFhr(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-move-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.fetalMovement}
                          </label>
                          <select
                            id={`ca-move-${contact.entryId}`}
                            value={corrAncMove}
                            onChange={(e) => setCorrAncMove(e.target.value)}
                            className="mh-input mt-1"
                          >
                            <option value="">
                              {en.clinicClinical.ancFields.fetalMovementUnset}
                            </option>
                            <option value="true">
                              {en.clinicClinical.ancFields.fetalMovementFelt}
                            </option>
                            <option value="false">
                              {en.clinicClinical.ancFields.fetalMovementNotFelt}
                            </option>
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor={`ca-next-${contact.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.clinicClinical.ancFields.nextVisitDate}
                          </label>
                          <input
                            id={`ca-next-${contact.entryId}`}
                            type="date"
                            value={corrAncNext}
                          onChange={(e) => setCorrAncNext(e.target.value)}
                          className="mh-input mt-1"
                        />
                      </div>
                    </div>

                    <ClinicAncExpandedFields
                      idPrefix={`ca-exp-${contact.entryId}`}
                      draft={corrAncExpanded}
                      onChange={setCorrAncExpanded}
                    />

                      <div>
                        <label
                          htmlFor={`ca-reason-${contact.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.correctionReasonLabel}
                        </label>
                        <input
                          id={`ca-reason-${contact.entryId}`}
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

        {historyAnc.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowAncHistory((p) => !p)}
              aria-expanded={showAncHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showAncHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} ({historyAnc.length})
              </span>
            </button>
            {showAncHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyAnc.map((contact) => (
                  <div
                    key={contact.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/60 p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[var(--brand-plum)]">
                      {en.pregnancy.detail.contactPrefix}{" "}
                      {contact.contactNumber} · {contact.contactDate}
                    </p>
                    <div className="mt-2">
                      <ClinicProvenancePills
                        origin={contact.origin}
                        authorName={contact.authorName}
                        clinicName={contact.clinicName}
                        verificationStatus={contact.verificationStatus}
                        verifiedBy={contact.verifiedBy}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Antenatal Investigations & Screening (MOH216 Page 7) */}
      <AntenatalInvestigationsSection
        mode="clinic"
        pregnancyId={pregnancyId}
        items={antenatalInvestigations}
        isActive={isActive}
        canWrite={canWrite}
        clinicId={clinicId}
        isDesignatedVerifier={isDesignatedVerifier}
        allPredecessors={allPredecessors}
        verifyingEntryId={verifyingEntryId}
        activeCorrectEntryId={phase2CorrectTarget?.entryId ?? null}
        activeRequestId={phase2CorrectTarget?.requestId ?? null}
        onClearActiveCorrection={() => setPhase2CorrectTarget(null)}
        onVerify={(entryId) => void handleVerify(entryId)}
        onMutated={loadRecord}
        onNotice={(msg) => setStatusNotice(msg)}
        onError={(err) => setActionError(err)}
      />

      {/* O-POCUS Ultrasound Findings (MOH216 Page 11) */}
      <OpocusFindingsSection
        mode="clinic"
        pregnancyId={pregnancyId}
        items={opocusFindings}
        isActive={isActive}
        canWrite={canWrite}
        clinicId={clinicId}
        isDesignatedVerifier={isDesignatedVerifier}
        allPredecessors={allPredecessors}
        verifyingEntryId={verifyingEntryId}
        activeCorrectEntryId={phase2CorrectTarget?.entryId ?? null}
        activeRequestId={phase2CorrectTarget?.requestId ?? null}
        onClearActiveCorrection={() => setPhase2CorrectTarget(null)}
        onVerify={(entryId) => void handleVerify(entryId)}
        onMutated={loadRecord}
        onNotice={(msg) => setStatusNotice(msg)}
        onError={(err) => setActionError(err)}
      />

      {/* Preventive Services & IFAS (MOH216 Page 13) */}
      <PreventiveInterventionsSection
        mode="clinic"
        pregnancyId={pregnancyId}
        items={preventiveInterventions}
        isActive={isActive}
        canWrite={canWrite}
        clinicId={clinicId}
        isDesignatedVerifier={isDesignatedVerifier}
        allPredecessors={allPredecessors}
        verifyingEntryId={verifyingEntryId}
        activeCorrectEntryId={phase2CorrectTarget?.entryId ?? null}
        activeRequestId={phase2CorrectTarget?.requestId ?? null}
        onClearActiveCorrection={() => setPhase2CorrectTarget(null)}
        onVerify={(entryId) => void handleVerify(entryId)}
        onMutated={loadRecord}
        onNotice={(msg) => setStatusNotice(msg)}
        onError={(err) => setActionError(err)}
      />

      {/* Birth Information & Reports */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.birth.card.heading}
          </h2>
          {canWrite && !showAddBirth ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setShowAddBirth(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicClinical.addBirthButton}</span>
            </button>
          ) : null}
        </div>

        {canWrite && showAddBirth ? (
          <form
            onSubmit={handleAddBirth}
            noValidate
            className="mt-4 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div>
              <label
                htmlFor="c-birth-place"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.birth.placeOfBirthLabel}
              </label>
              <input
                id="c-birth-place"
                type="text"
                required
                value={birthPlace}
                onChange={(e) => setBirthPlace(e.target.value)}
                placeholder={en.birth.placeOfBirthPlaceholder}
                className="mh-input mt-1"
              />
            </div>

            {newborns.map((draft, idx) => (
              <fieldset
                key={draft.key}
                className="space-y-3 rounded-xl border border-[#230A49]/10 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-xs font-bold text-[var(--brand-plum)]">
                    {en.birth.newbornHeadingPrefix} {idx + 1}
                  </legend>
                  {newborns.length > 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setNewborns((prev) =>
                          prev.filter((item) => item.key !== draft.key),
                        )
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--status-error-ink)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{en.birth.removeNewbornButton}</span>
                    </button>
                  ) : null}
                </div>

                {(data.birthEvent?.newbornOutcomes.length ?? 0) > 0 ? (
                  <div>
                    <label
                      htmlFor={`cb-outcome-link-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.clinicClinical.existingOutcomeLabel}
                    </label>
                    <select
                      id={`cb-outcome-link-${draft.key}`}
                      value={draft.existingOutcomeId}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, existingOutcomeId: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    >
                      <option value="">
                        {en.clinicClinical.newOutcomeOption}
                      </option>
                      {(data.birthEvent?.newbornOutcomes ?? []).map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor={`cb-date-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.birthDateLabel}
                    </label>
                    <input
                      id={`cb-date-${draft.key}`}
                      type="date"
                      required
                      value={draft.birthDate}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, birthDate: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`cb-time-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.birthTimeLabel}
                    </label>
                    <input
                      id={`cb-time-${draft.key}`}
                      type="time"
                      value={draft.birthTime}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, birthTime: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`cb-mode-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.modeOfBirthLabel}
                    </label>
                    <input
                      id={`cb-mode-${draft.key}`}
                      type="text"
                      required
                      value={draft.modeOfBirth}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, modeOfBirth: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`cb-out-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.outcomeLabel}
                    </label>
                    <select
                      id={`cb-out-${draft.key}`}
                      value={draft.outcome}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? {
                                  ...item,
                                  outcome: e.target.value as
                                    | "LIVE_BIRTH"
                                    | "STILLBIRTH",
                                }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    >
                      <option value="LIVE_BIRTH">
                        {en.birth.outcomes.LIVE_BIRTH}
                      </option>
                      <option value="STILLBIRTH">
                        {en.birth.outcomes.STILLBIRTH}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`cb-sex-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.sexLabel}
                    </label>
                    <select
                      id={`cb-sex-${draft.key}`}
                      value={draft.sex}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, sex: e.target.value as ChildSex }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    >
                      <option value="FEMALE">
                        {en.birth.sexOptions.FEMALE}
                      </option>
                      <option value="MALE">{en.birth.sexOptions.MALE}</option>
                      <option value="UNSPECIFIED">
                        {en.birth.sexOptions.UNSPECIFIED}
                      </option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor={`cb-name-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.provisionalNameLabel}
                    </label>
                    <input
                      id={`cb-name-${draft.key}`}
                      type="text"
                      value={draft.provisionalName}
                      onChange={(e) =>
                        setNewborns((prev) =>
                          prev.map((item) =>
                            item.key === draft.key
                              ? { ...item, provisionalName: e.target.value }
                              : item,
                          ),
                        )
                      }
                      className="mh-input mt-1"
                    />
                  </div>
                </div>
              </fieldset>
            ))}

            {newborns.length < 6 ? (
              <button
                type="button"
                onClick={() => {
                  setNewborns((prev) => [
                    ...prev,
                    {
                      key: nextNewbornKey,
                      existingOutcomeId: "",
                      birthDate: "",
                      birthTime: "",
                      modeOfBirth: "Vaginal delivery",
                      outcome: "LIVE_BIRTH",
                      provisionalName: "",
                      sex: "UNSPECIFIED",
                    },
                  ]);
                  setNextNewbornKey((k) => k + 1);
                }}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{en.birth.addNewbornButton}</span>
              </button>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={birthSaving}
                className="mh-btn-primary text-xs"
              >
                {birthSaving
                  ? en.clinicClinical.savingEntryButton
                  : en.clinicClinical.saveEntryButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAddBirth(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicClinical.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {currentBirthReports.length === 0 ? (
          <p className="mt-4 text-sm text-[var(--text-muted)]">
            {en.clinicClinical.notRecorded}
          </p>
        ) : (
          <div className="mt-4 space-y-3.5">
            {currentBirthReports.map((report) => {
              const isCorrecting =
                correctingEntryId === report.entryId &&
                correctingType === "BIRTH_REPORT";
              return (
                <article
                  key={report.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {outcomesById.get(report.newbornOutcomeId) ?? "Newborn"} ·{" "}
                      {report.birthDate}
                      {report.birthTime ? ` · ${report.birthTime}` : ""}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.birth.outcomes[report.outcome]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--text-charcoal)]">
                    {report.modeOfBirth} · {report.placeOfBirth}
                  </p>
                  <div className="mt-3">
                    <ClinicProvenancePills
                      origin={report.origin}
                      authorName={report.authorName}
                      clinicName={report.clinicName}
                      verificationStatus={report.verificationStatus}
                      verifiedBy={report.verifiedBy}
                    />
                  </div>
                  {canWrite && !isCorrecting ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {canCorrectEntry(report) ? (
                        <button
                          type="button"
                          onClick={() => openBirthCorrection(report)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                        >
                          <PencilLine
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>{en.clinicClinical.correctButton}</span>
                        </button>
                      ) : null}
                      {canVerifyEntry(report) ? (
                        <button
                          type="button"
                          disabled={verifyingEntryId === report.entryId}
                          onClick={() => void handleVerify(report.entryId)}
                          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>
                            {verifyingEntryId === report.entryId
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
                            htmlFor={`cb-corr-date-${report.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.birth.birthDateLabel}
                          </label>
                          <input
                            id={`cb-corr-date-${report.entryId}`}
                            type="date"
                            required
                            value={corrBirthDate}
                            onChange={(e) => setCorrBirthDate(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`cb-corr-time-${report.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.birth.birthTimeLabel}
                          </label>
                          <input
                            id={`cb-corr-time-${report.entryId}`}
                            type="time"
                            value={corrBirthTime}
                            onChange={(e) => setCorrBirthTime(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`cb-corr-mode-${report.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.birth.modeOfBirthLabel}
                          </label>
                          <input
                            id={`cb-corr-mode-${report.entryId}`}
                            type="text"
                            required
                            value={corrBirthMode}
                            onChange={(e) => setCorrBirthMode(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`cb-corr-out-${report.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.birth.outcomeLabel}
                          </label>
                          <select
                            id={`cb-corr-out-${report.entryId}`}
                            value={corrBirthOutcome}
                            onChange={(e) =>
                              setCorrBirthOutcome(
                                e.target.value as "LIVE_BIRTH" | "STILLBIRTH",
                              )
                            }
                            className="mh-input mt-1"
                          >
                            <option value="LIVE_BIRTH">
                              {en.birth.outcomes.LIVE_BIRTH}
                            </option>
                            <option value="STILLBIRTH">
                              {en.birth.outcomes.STILLBIRTH}
                            </option>
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label
                            htmlFor={`cb-corr-place-${report.entryId}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.birth.placeOfBirthLabel}
                          </label>
                          <input
                            id={`cb-corr-place-${report.entryId}`}
                            type="text"
                            required
                            value={corrBirthPlace}
                            onChange={(e) => setCorrBirthPlace(e.target.value)}
                            className="mh-input mt-1"
                          />
                        </div>
                      </div>
                      <div>
                        <label
                          htmlFor={`cb-corr-reason-${report.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.clinicClinical.correctionReasonLabel}
                        </label>
                        <input
                          id={`cb-corr-reason-${report.entryId}`}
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

        {historyBirthReports.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowBirthHistory((p) => !p)}
              aria-expanded={showBirthHistory}
              className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)]"
            >
              {showBirthHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.clinicClinical.previousVersions} (
                {historyBirthReports.length})
              </span>
            </button>
            {showBirthHistory ? (
              <div className="mt-3 space-y-2.5">
                {historyBirthReports.map((report) => (
                  <div
                    key={report.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/60 p-3.5 text-xs"
                  >
                    <p className="font-semibold text-[var(--brand-plum)]">
                      {report.birthDate} · {en.birth.outcomes[report.outcome]} ·{" "}
                      {report.placeOfBirth}
                    </p>
                    <div className="mt-2">
                      <ClinicProvenancePills
                        origin={report.origin}
                        authorName={report.authorName}
                        clinicName={report.clinicName}
                        verificationStatus={report.verificationStatus}
                        verifiedBy={report.verifiedBy}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Childbirth / Delivery Record & Maternal Postnatal Care (MOH216 Pages 15 & 24-26) */}
      <DeliveryAndPostnatalSection
        mode="clinic"
        pregnancyId={pregnancyId}
        deliveryRecords={deliveryRecords}
        maternalPostnatalVisits={maternalPostnatalVisits}
        canWrite={canWrite}
        clinicId={clinicId}
        isDesignatedVerifier={isDesignatedVerifier}
        allPredecessors={allPredecessors}
        verifyingEntryId={verifyingEntryId}
        activeCorrectEntryId={phase2CorrectTarget?.entryId ?? null}
        activeRequestId={phase2CorrectTarget?.requestId ?? null}
        onClearActiveCorrection={() => setPhase2CorrectTarget(null)}
        onVerify={(entryId) => void handleVerify(entryId)}
        onMutated={loadRecord}
        onNotice={(msg) => setStatusNotice(msg)}
        onError={(err) => setActionError(err)}
      />

      {/* Restricted Clinical Section: Serology/HIV & Confidential IPV (HEALTHCARE_WORKER ONLY, Audited) */}
      {canWrite ? (
        <ClinicSensitivePregnancySection
          pregnancyId={pregnancyId}
          clinicId={clinicId}
          isDesignatedVerifier={isDesignatedVerifier}
          activeCorrectEntryId={phase2CorrectTarget?.entryId ?? null}
          activeRequestId={phase2CorrectTarget?.requestId ?? null}
          onClearActiveCorrection={() => setPhase2CorrectTarget(null)}
          onNotice={(msg) => setStatusNotice(msg)}
          onError={(err) => setActionError(err)}
        />
      ) : null}
    </div>
  );
}
