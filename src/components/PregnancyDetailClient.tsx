"use client";

import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Baby,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PencilLine,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { AntenatalInvestigationsSection } from "@/components/AntenatalInvestigationsSection";
import {
  ClinicCorrectionRequestControl,
  ProvenancePills,
} from "@/components/ClinicalProvenanceControls";
import { DeliveryAndPostnatalSection } from "@/components/DeliveryAndPostnatalSection";
import { MaternalBookingProfileSummaryCard } from "@/components/MaternalBookingProfileSection";
import { MaternalWeightPlot } from "@/components/MaternalWeightPlot";
import { MotherConfidentialSerologyDisclosure } from "@/components/MotherConfidentialSerologyDisclosure";
import type { SerializedObstetricSummary } from "@/components/MotherObstetricForm";
import { OpocusFindingsSection } from "@/components/OpocusFindingsSection";
import { PreventiveInterventionsSection } from "@/components/PreventiveInterventionsSection";
import type {
  BirthOutcome,
  ChildSex,
  PregnancyState,
  ProposalState,
  RecordOrigin,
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

export interface SerializedPregnancyEpisode {
  id: string;
  currentState: PregnancyState;
  createdAt: string;
  closedAt: string | null;
}

export interface SerializedDatingEntry {
  id: string;
  entryId: string;
  lmpDate: string | null;
  eddDate: string | null;
  isCurrent: boolean;
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
  verifiedBy: string | null;
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

export interface SerializedAncContact {
  id: string;
  entryId: string;
  origin: RecordOrigin;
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
  predecessorEntryId: string | null;
  correctionReason: string | null;
  entryTimestamp: string;
}

export interface SerializedBirthReport {
  id: string;
  entryId: string;
  newbornLabel: string;
  birthDate: string;
  birthTime: string | null;
  modeOfBirth: string;
  outcome: BirthOutcome;
  placeOfBirth: string;
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
}

export interface SerializedBirthProposal {
  id: string;
  state: ProposalState;
  provisionalName: string | null;
  sex: ChildSex;
  birthDate: string;
}

export interface SerializedBirthInfo {
  reports: ReadonlyArray<SerializedBirthReport>;
  proposals: ReadonlyArray<SerializedBirthProposal>;
}

interface PregnancyDetailClientProps {
  pregnancy: SerializedPregnancyEpisode;
  gestationalEstimate: GestationalEstimate | null;
  maternalBookingProfiles?: ReadonlyArray<SerializedMaternalBookingProfile>;
  datingEntries: ReadonlyArray<SerializedDatingEntry>;
  ancContacts: ReadonlyArray<SerializedAncContact>;
  antenatalInvestigations?: ReadonlyArray<SerializedAntenatalInvestigation>;
  opocusFindings?: ReadonlyArray<SerializedOpocusFinding>;
  preventiveInterventions?: ReadonlyArray<SerializedPreventiveIntervention>;
  deliveryRecords?: ReadonlyArray<SerializedDeliveryRecord>;
  maternalPostnatalVisits?: ReadonlyArray<SerializedMaternalPostnatalVisit>;
  birthInfo: SerializedBirthInfo | null;
  obstetricSummary?: SerializedObstetricSummary | null;
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function PregnancyDetailClient({
  pregnancy,
  gestationalEstimate,
  maternalBookingProfiles = [],
  datingEntries,
  ancContacts,
  antenatalInvestigations = [],
  opocusFindings = [],
  preventiveInterventions = [],
  deliveryRecords = [],
  maternalPostnatalVisits = [],
  birthInfo,
  obstetricSummary = null,
}: PregnancyDetailClientProps) {
  const router = useRouter();
  const isActive = pregnancy.currentState === "ACTIVE";
  const canReportBirth =
    pregnancy.currentState === "ACTIVE" ||
    pregnancy.currentState === "CLOSED_WITH_BIRTH";

  const motherBirthReports = (birthInfo?.reports ?? []).filter(
    (report) => report.origin === "MOTHER_REPORTED",
  );
  const clinicBirthReports = (birthInfo?.reports ?? []).filter(
    (report) => report.origin === "CLINIC_RECORDED",
  );
  const pendingBirthProposals = (birthInfo?.proposals ?? []).filter(
    (proposal) => proposal.state === "PENDING",
  );
  const onHoldBirthProposals = (birthInfo?.proposals ?? []).filter(
    (proposal) => proposal.state === "ON_HOLD",
  );

  const currentDating = datingEntries.filter((entry) => entry.isCurrent);
  const historyDating = datingEntries.filter((entry) => !entry.isCurrent);
  const currentMotherDating =
    currentDating.find((entry) => entry.origin === "MOTHER_REPORTED") ?? null;
  const currentClinicDating =
    currentDating.find((entry) => entry.origin === "CLINIC_RECORDED") ?? null;

  const currentBookingProfile =
    maternalBookingProfiles.find((p) => p.isCurrent) ?? null;
  const historyBookingProfiles = maternalBookingProfiles.filter(
    (p) => !p.isCurrent,
  );

  const currentAnc = ancContacts.filter((entry) => entry.isCurrent);
  const historyAnc = ancContacts.filter((entry) => !entry.isCurrent);

  const basisLmpDate =
    gestationalEstimate?.basisLmpDate ??
    currentClinicDating?.lmpDate ??
    currentMotherDating?.lmpDate ??
    null;

  const maternalWeightPoints = buildMaternalWeightPlotPoints({
    bookingProfiles: maternalBookingProfiles,
    ancContacts,
    basisLmpDate,
    bookingLabel: en.clinicClinical.maternalWeightPlot.bookingSourceLabel,
    contactPrefix: en.pregnancy.detail.contactPrefix,
  });

  const usedMotherNumbers = new Set(
    currentAnc
      .filter((entry) => entry.origin === "MOTHER_REPORTED")
      .map((entry) => entry.contactNumber),
  );
  const firstAvailableContactNumber =
    ANC_CONTACT_NUMBERS.find((num) => !usedMotherNumbers.has(num)) ?? 1;

  // Global status message
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showBookingHistory, setShowBookingHistory] = useState(false);

  // Dating update form state
  const [showDatingForm, setShowDatingForm] = useState(false);
  const [showDatingHistory, setShowDatingHistory] = useState(false);
  const [datingLmp, setDatingLmp] = useState(currentMotherDating?.lmpDate ?? "");
  const [datingEdd, setDatingEdd] = useState(currentMotherDating?.eddDate ?? "");
  const [datingReason, setDatingReason] = useState("");
  const [datingSaving, setDatingSaving] = useState(false);
  const [datingError, setDatingError] = useState<string | null>(null);
  const [datingFieldErrors, setDatingFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Add ANC form state (strictly 3 fields)
  const [showAncForm, setShowAncForm] = useState(false);
  const [showAncHistory, setShowAncHistory] = useState(false);
  const [ancNumber, setAncNumber] = useState<number>(
    firstAvailableContactNumber,
  );
  const [ancDate, setAncDate] = useState("");
  const [ancNextVisitDate, setAncNextVisitDate] = useState("");
  const [ancSaving, setAncSaving] = useState(false);
  const [ancError, setAncError] = useState<string | null>(null);
  const [ancFieldErrors, setAncFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Inline ANC correction state
  const [correctingEntryId, setCorrectingEntryId] = useState<string | null>(
    null,
  );
  const [corrNumber, setCorrNumber] = useState<number>(1);
  const [corrDate, setCorrDate] = useState("");
  const [corrNextVisitDate, setCorrNextVisitDate] = useState("");
  const [corrReason, setCorrReason] = useState("");
  const [corrSaving, setCorrSaving] = useState(false);
  const [corrError, setCorrError] = useState<string | null>(null);
  const [corrFieldErrors, setCorrFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Close pregnancy confirmation state
  const [confirmCloseOpen, setConfirmCloseOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);

  function openDatingUpdateForm() {
    setDatingLmp(currentMotherDating?.lmpDate ?? "");
    setDatingEdd(currentMotherDating?.eddDate ?? "");
    setDatingReason("");
    setDatingError(null);
    setDatingFieldErrors({});
    setShowDatingForm(true);
  }

  function openAncCorrection(contact: SerializedAncContact) {
    setCorrectingEntryId(contact.entryId);
    setCorrNumber(contact.contactNumber);
    setCorrDate(contact.contactDate);
    setCorrNextVisitDate(contact.nextVisitDate ?? "");
    setCorrReason("");
    setCorrError(null);
    setCorrFieldErrors({});
  }

  async function handleDatingSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (datingSaving) {
      return;
    }

    setDatingSaving(true);
    setDatingError(null);
    setDatingFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/pregnancies/${pregnancy.id}/dating`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lmpDate: datingLmp.trim().length > 0 ? datingLmp.trim() : null,
          eddDate: datingEdd.trim().length > 0 ? datingEdd.trim() : null,
          correctionReason: datingReason,
        }),
      });

      if (response.ok) {
        setShowDatingForm(false);
        setDatingReason("");
        setStatusNotice(en.pregnancy.detail.datingUpdatedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setDatingError(payload?.error?.message ?? en.common.unexpectedError);
      setDatingFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setDatingError(en.common.networkError);
    } finally {
      setDatingSaving(false);
    }
  }

  async function handleAddAncSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ancSaving) {
      return;
    }

    setAncSaving(true);
    setAncError(null);
    setAncFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/pregnancies/${pregnancy.id}/anc`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          contactNumber: ancNumber,
          contactDate: ancDate.trim(),
          nextVisitDate:
            ancNextVisitDate.trim().length > 0
              ? ancNextVisitDate.trim()
              : null,
        }),
      });

      if (response.ok) {
        setShowAncForm(false);
        setAncDate("");
        setAncNextVisitDate("");
        setStatusNotice(en.pregnancy.detail.ancSavedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setAncError(payload?.error?.message ?? en.common.unexpectedError);
      setAncFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setAncError(en.common.networkError);
    } finally {
      setAncSaving(false);
    }
  }

  async function handleCorrectAncSubmit(
    event: FormEvent<HTMLFormElement>,
    entryId: string,
  ) {
    event.preventDefault();
    if (corrSaving) {
      return;
    }

    setCorrSaving(true);
    setCorrError(null);
    setCorrFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(
        `/api/pregnancies/${pregnancy.id}/anc/${entryId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            contactNumber: corrNumber,
            contactDate: corrDate.trim(),
            nextVisitDate:
              corrNextVisitDate.trim().length > 0
                ? corrNextVisitDate.trim()
                : null,
            correctionReason: corrReason,
          }),
        },
      );

      if (response.ok) {
        setCorrectingEntryId(null);
        setCorrReason("");
        setStatusNotice(en.pregnancy.detail.ancCorrectedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setCorrError(payload?.error?.message ?? en.common.unexpectedError);
      setCorrFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setCorrError(en.common.networkError);
    } finally {
      setCorrSaving(false);
    }
  }

  async function handleClosePregnancy() {
    if (closing) {
      return;
    }

    setClosing(true);
    setCloseError(null);

    try {
      const response = await fetch(`/api/pregnancies/${pregnancy.id}/close`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        setConfirmCloseOpen(false);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setCloseError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setCloseError(en.common.networkError);
    } finally {
      setClosing(false);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/journey"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.pregnancy.detail.backToJourney}</span>
      </Link>

      {/* Top Summary & Gestational Estimate */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {en.pregnancy.detail.title}
          </h1>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              isActive
                ? "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                : "bg-[var(--surface-lilac)] text-[var(--brand-plum)]"
            }`}
          >
            {en.pregnancy.states[pregnancy.currentState]}
          </span>
        </div>

        <p className="mt-1.5 text-xs font-medium text-[var(--text-muted)]">
          {en.pregnancy.detail.startedPrefix}: {pregnancy.createdAt}
          {pregnancy.closedAt
            ? ` · ${en.pregnancy.detail.closedPrefix}: ${pregnancy.closedAt}`
            : ""}
        </p>

        {obstetricSummary ? (
          <div className="mt-4 rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/50 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[var(--brand-plum)]">
                {en.obstetric.heading}
              </span>
              <span className="font-semibold text-[var(--text-charcoal)]">
                {en.obstetric.gravidaLabel}:{" "}
                {obstetricSummary.gravida ?? en.obstetric.notRecorded} ·{" "}
                {en.obstetric.parityLabel}:{" "}
                {obstetricSummary.parity ?? en.obstetric.notRecorded}
              </span>
            </div>
            <p className="mt-1 text-[var(--text-muted)]">
              {obstetricSummary.origin === "CLINIC_RECORDED"
                ? `${en.pregnancy.provenance.sourceClinic}${obstetricSummary.clinicName ? ` · ${obstetricSummary.clinicName}` : ""}`
                : en.pregnancy.provenance.sourceMother}{" "}
              · {en.pregnancy.provenance.authorPrefix}:{" "}
              {obstetricSummary.authorName}
            </p>
          </div>
        ) : null}

        {!isActive ? (
          <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3 text-sm font-medium text-[var(--brand-plum)]">
            {en.pregnancy.detail.closedBanner}
          </div>
        ) : null}

        {isActive && gestationalEstimate ? (
          <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] p-4">
            <p className="text-2xl font-extrabold text-[var(--brand-plum)]">
              {en.pregnancy.estimate.weekPrefix} {gestationalEstimate.weeks}{" "}
              <span className="text-sm font-semibold text-[var(--brand-royal)]">
                {en.pregnancy.estimate.estimateTag}
              </span>
            </p>
            <p className="mt-1 text-xs font-semibold text-[var(--brand-plum)]">
              {gestationalEstimate.basisSource === "CLINIC_RECORDED"
                ? en.pregnancy.estimate.basisClinic
                : en.pregnancy.estimate.basisMother}
              {gestationalEstimate.clinicName
                ? ` · ${gestationalEstimate.clinicName}`
                : ""}
            </p>

            {gestationalEstimate.differsFromMother &&
            currentClinicDating?.lmpDate &&
            currentMotherDating?.lmpDate ? (
              <div className="mt-3 rounded-xl bg-white p-3 text-xs text-[var(--text-charcoal)]">
                <p className="font-semibold text-[var(--brand-plum)]">
                  {en.pregnancy.estimate.bothDatesNote}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                  <span>
                    <strong className="text-[var(--brand-plum)]">
                      {en.pregnancy.estimate.clinicLmpLabel}:
                    </strong>{" "}
                    {currentClinicDating.lmpDate}
                  </span>
                  <span>
                    <strong className="text-[var(--brand-plum)]">
                      {en.pregnancy.estimate.yourLmpLabel}:
                    </strong>{" "}
                    {currentMotherDating.lmpDate}
                  </span>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {canReportBirth ? (
          <div className="mt-4">
            <Link
              href={`/pregnancies/${pregnancy.id}/birth`}
              className="mh-btn-secondary w-full gap-2 text-sm"
            >
              <Baby className="h-4 w-4" aria-hidden="true" />
              <span>{en.birth.reportButton}</span>
            </Link>
          </div>
        ) : null}
      </section>

      {/* Birth Information Card (Mother and Clinic reports displayed separately) */}
      {birthInfo && birthInfo.reports.length > 0 ? (
        <section className="mh-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.birth.card.heading}
            </h2>
          </div>

          {pendingBirthProposals.length > 0 ? (
            <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] p-4">
              <p className="text-xs font-semibold text-[var(--brand-plum)]">
                {pendingBirthProposals.length === 1
                  ? en.birth.card.pendingProposalNotice
                  : en.birth.card.pendingProposalsMultipleNotice}
              </p>
              <Link
                href="/children"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
              >
                <span>{en.birth.card.reviewProposalsCta}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}

          {onHoldBirthProposals.length > 0 ? (
            <div className="mt-3 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)]/70 p-4">
              <p className="text-xs font-semibold text-[var(--brand-plum)]">
                {en.birth.card.onHoldProposalNotice}
              </p>
              <Link
                href="/children"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
              >
                <span>{en.birth.card.reviewProposalsCta}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          ) : null}

          {motherBirthReports.length > 0 ? (
            <div className="mt-4 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--brand-plum)]">
                {en.birth.card.motherReportsHeading}
              </h3>
              {motherBirthReports.map((report) => (
                <article
                  key={report.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--brand-plum)]">
                      {report.newbornLabel}
                    </p>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.birth.outcomes[report.outcome]}
                    </span>
                  </div>
                  <dl className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.dateLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.birthDate}
                        {report.birthTime ? ` · ${report.birthTime}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.modeLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.modeOfBirth}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.placeLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.placeOfBirth}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3">
                    <ProvenancePills
                      origin={report.origin}
                      authorName={report.authorName}
                      clinicName={report.clinicName}
                      verificationStatus={report.verificationStatus}
                    />
                  </div>
                </article>
              ))}
            </div>
          ) : null}

          {clinicBirthReports.length > 0 ? (
            <div className="mt-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--brand-plum)]">
                {en.birth.card.clinicReportsHeading}
              </h3>
              {clinicBirthReports.map((report) => (
                <article
                  key={report.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[var(--brand-plum)]">
                      {report.newbornLabel}
                    </p>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.birth.outcomes[report.outcome]}
                    </span>
                  </div>
                  <dl className="mt-2.5 grid grid-cols-2 gap-2.5 text-xs">
                    <div>
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.dateLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.birthDate}
                        {report.birthTime ? ` · ${report.birthTime}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.modeLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.modeOfBirth}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="font-medium text-[var(--text-muted)]">
                        {en.birth.card.placeLabel}
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                        {report.placeOfBirth}
                      </dd>
                    </div>
                  </dl>
                  <div className="mt-3">
                    <ProvenancePills
                      origin={report.origin}
                      authorName={report.authorName}
                      clinicName={report.clinicName}
                      verificationStatus={report.verificationStatus}
                    />
                  </div>
                  <ClinicCorrectionRequestControl
                    entryId={report.entryId}
                    onSubmitted={(msg) => setStatusNotice(msg)}
                  />
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}

      <div aria-live="polite">
        {statusNotice ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusNotice}</span>
          </div>
        ) : null}
      </div>

      {/* Pregnancy Dating Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.pregnancy.detail.datingHeading}
          </h2>
          {isActive && !showDatingForm ? (
            <button
              type="button"
              onClick={openDatingUpdateForm}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
            >
              <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.pregnancy.detail.updateDatingButton}</span>
            </button>
          ) : null}
        </div>

        <div className="mt-4 space-y-4">
          {currentDating.map((entry) => (
            <div
              key={entry.entryId}
              className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
            >
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    {en.pregnancy.detail.lmpLabel}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                    {entry.lmpDate ?? en.pregnancy.detail.notRecorded}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-semibold text-[var(--text-muted)]">
                    {en.pregnancy.detail.eddLabel}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                    {entry.eddDate ?? en.pregnancy.detail.notRecorded}
                  </dd>
                </div>
              </dl>

              <div className="mt-3">
                <ProvenancePills
                  origin={entry.origin}
                  authorName={entry.authorName}
                  clinicName={entry.clinicName}
                  verificationStatus={entry.verificationStatus}
                />
              </div>

              {entry.correctionReason ? (
                <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                  <strong className="font-semibold text-[var(--brand-plum)]">
                    {en.pregnancy.detail.reasonPrefix}
                  </strong>{" "}
                  {entry.correctionReason}
                </p>
              ) : null}

              {entry.origin === "CLINIC_RECORDED" ? (
                <ClinicCorrectionRequestControl
                  entryId={entry.entryId}
                  onSubmitted={(msg) => setStatusNotice(msg)}
                />
              ) : null}
            </div>
          ))}
        </div>

        {/* Inline Linked Dating Update Form */}
        {isActive && showDatingForm ? (
          <form
            onSubmit={handleDatingSubmit}
            noValidate
            className="mt-5 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <div aria-live="polite">
              {datingError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{datingError}</span>
                </div>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="dating-update-lmp"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.lmpLabel}
              </label>
              <input
                id="dating-update-lmp"
                type="date"
                value={datingLmp}
                onChange={(event) => setDatingLmp(event.target.value)}
                aria-invalid={Boolean(datingFieldErrors.lmpDate?.length)}
                className="mh-input mt-1.5"
              />
              {datingFieldErrors.lmpDate?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {datingFieldErrors.lmpDate[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="dating-update-edd"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.eddLabel}
              </label>
              <input
                id="dating-update-edd"
                type="date"
                value={datingEdd}
                onChange={(event) => setDatingEdd(event.target.value)}
                aria-invalid={Boolean(datingFieldErrors.eddDate?.length)}
                className="mh-input mt-1.5"
              />
              {datingFieldErrors.eddDate?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {datingFieldErrors.eddDate[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="dating-update-reason"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.correctionReasonLabel}
              </label>
              <input
                id="dating-update-reason"
                type="text"
                required
                value={datingReason}
                onChange={(event) => setDatingReason(event.target.value)}
                placeholder={en.pregnancy.detail.correctionReasonPlaceholder}
                aria-invalid={Boolean(
                  datingFieldErrors.correctionReason?.length,
                )}
                className="mh-input mt-1.5"
              />
              {datingFieldErrors.correctionReason?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {datingFieldErrors.correctionReason[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="submit"
                disabled={datingSaving}
                className="mh-btn-primary flex-1 text-sm"
              >
                {datingSaving
                  ? en.pregnancy.detail.savingDatingButton
                  : en.pregnancy.detail.saveDatingButton}
              </button>
              <button
                type="button"
                onClick={() => setShowDatingForm(false)}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                {en.pregnancy.detail.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {/* Dating History Disclosure */}
        {historyDating.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowDatingHistory((prev) => !prev)}
              aria-expanded={showDatingHistory}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
            >
              {showDatingHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {showDatingHistory
                  ? en.pregnancy.detail.hideHistoryButton
                  : `${en.pregnancy.detail.viewHistoryButton} (${historyDating.length})`}
              </span>
            </button>

            {showDatingHistory ? (
              <div className="mt-3 space-y-3">
                {historyDating.map((entry) => (
                  <div
                    key={entry.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.supersededBadge}
                      </span>
                    </div>
                    <p className="mt-2 text-xs font-medium text-[var(--text-charcoal)]">
                      {en.journey.lmpLabel}:{" "}
                      {entry.lmpDate ?? en.pregnancy.detail.notRecorded} ·{" "}
                      {en.journey.eddLabel}:{" "}
                      {entry.eddDate ?? en.pregnancy.detail.notRecorded}
                    </p>
                    <div className="mt-2.5">
                      <ProvenancePills
                        origin={entry.origin}
                        authorName={entry.authorName}
                        clinicName={entry.clinicName}
                        verificationStatus={entry.verificationStatus}
                      />
                    </div>
                    {entry.correctionReason ? (
                      <p className="mt-2 text-xs text-[var(--brand-plum)]">
                        <strong>{en.pregnancy.detail.reasonPrefix}</strong>{" "}
                        {entry.correctionReason}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Maternal Booking Profile & 1st-Visit Exam (Read-only Clinic Record) */}
      <section className="mh-card p-6">
        <h2 className="text-lg font-bold text-[var(--brand-plum)]">
          {en.clinicClinical.bookingProfile.heading}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          {en.clinicClinical.bookingProfile.subtitle}
        </p>

        {currentBookingProfile ? (
          <div className="mt-4">
            <MaternalBookingProfileSummaryCard
              profile={currentBookingProfile}
              mode="mother"
              onMotherCorrectionRequested={(msg) => setStatusNotice(msg)}
            />
          </div>
        ) : (
          <p className="mt-3 text-sm text-[var(--text-muted)]">
            {en.clinicClinical.bookingProfile.emptyMother}
          </p>
        )}

        {historyBookingProfiles.length > 0 ? (
          <div className="mt-4 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowBookingHistory((prev) => !prev)}
              aria-expanded={showBookingHistory}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
            >
              {showBookingHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.pregnancy.detail.previousVersionsHeading} (
                {historyBookingProfiles.length})
              </span>
            </button>
            {showBookingHistory ? (
              <div className="mt-3 space-y-3">
                {historyBookingProfiles.map((profile) => (
                  <MaternalBookingProfileSummaryCard
                    key={profile.entryId}
                    profile={profile}
                    mode="mother"
                  />
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Maternal Weight Progression Plot */}
      <MaternalWeightPlot points={maternalWeightPoints} />

      {/* Antenatal Visits (ANC) Section */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.pregnancy.detail.ancHeading}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {en.pregnancy.detail.ancSubtitle}
            </p>
          </div>

          {isActive && !showAncForm ? (
            <button
              type="button"
              onClick={() => {
                setAncNumber(firstAvailableContactNumber);
                setAncError(null);
                setAncFieldErrors({});
                setShowAncForm(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.pregnancy.detail.addAncButton}</span>
            </button>
          ) : null}
        </div>

        {/* Strict 3-Field Mother ANC Form (My ANC Visit Diary) */}
        {isActive && showAncForm ? (
          <form
            onSubmit={handleAddAncSubmit}
            noValidate
            className="mt-5 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
          >
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-plum)]">
              {en.pregnancy.detail.motherDiaryHeading}
            </p>
            <div aria-live="polite">
              {ancError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{ancError}</span>
                </div>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="anc-add-number"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.contactNumberLabel}
              </label>
              <select
                id="anc-add-number"
                value={ancNumber}
                onChange={(event) => setAncNumber(Number(event.target.value))}
                aria-invalid={Boolean(ancFieldErrors.contactNumber?.length)}
                className="mh-input mt-1.5"
              >
                {ANC_CONTACT_NUMBERS.map((num) => (
                  <option key={num} value={num}>
                    {en.pregnancy.detail.contactPrefix} {num}
                  </option>
                ))}
              </select>
              {ancFieldErrors.contactNumber?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {ancFieldErrors.contactNumber[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="anc-add-date"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.contactDateLabel}
              </label>
              <input
                id="anc-add-date"
                type="date"
                required
                value={ancDate}
                onChange={(event) => setAncDate(event.target.value)}
                aria-invalid={Boolean(ancFieldErrors.contactDate?.length)}
                className="mh-input mt-1.5"
              />
              {ancFieldErrors.contactDate?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {ancFieldErrors.contactDate[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="anc-add-next-visit"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.detail.nextVisitDateLabel}
              </label>
              <input
                id="anc-add-next-visit"
                type="date"
                value={ancNextVisitDate}
                onChange={(event) => setAncNextVisitDate(event.target.value)}
                aria-invalid={Boolean(ancFieldErrors.nextVisitDate?.length)}
                className="mh-input mt-1.5"
              />
              {ancFieldErrors.nextVisitDate?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {ancFieldErrors.nextVisitDate[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="submit"
                disabled={ancSaving}
                className="mh-btn-primary flex-1 text-sm"
              >
                {ancSaving
                  ? en.pregnancy.detail.savingAncButton
                  : en.pregnancy.detail.saveAncButton}
              </button>
              <button
                type="button"
                onClick={() => setShowAncForm(false)}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                {en.pregnancy.detail.cancelButton}
              </button>
            </div>
          </form>
        ) : null}

        {/* Current ANC Contacts List */}
        {currentAnc.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-5 text-center">
            <p className="text-sm font-semibold text-[var(--brand-plum)]">
              {en.pregnancy.detail.ancEmptyTitle}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--brand-plum)]">
              {en.pregnancy.detail.ancEmptyBody}
            </p>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {currentAnc.map((contact) => {
              const isClinic = contact.origin === "CLINIC_RECORDED";
              const isCorrecting = correctingEntryId === contact.entryId;
              const clinicMeasurements: Array<{ label: string; value: string }> =
                [];

              if (isClinic) {
                const m = en.pregnancy.detail.measurements;
                if (contact.recordedGestation) {
                  clinicMeasurements.push({
                    label: m.gestation,
                    value: contact.recordedGestation,
                  });
                }
                if (contact.weightKg !== null) {
                  clinicMeasurements.push({
                    label: m.weight,
                    value: `${contact.weightKg}`,
                  });
                }
                if (
                  contact.bpSystolic !== null ||
                  contact.bpDiastolic !== null
                ) {
                  clinicMeasurements.push({
                    label: m.bloodPressure,
                    value: `${contact.bpSystolic ?? "—"} / ${contact.bpDiastolic ?? "—"}`,
                  });
                }
                if (contact.hbGDl !== null) {
                  clinicMeasurements.push({
                    label: m.haemoglobin,
                    value: `${contact.hbGDl}`,
                  });
                }
                if (contact.muacCm !== null) {
                  clinicMeasurements.push({
                    label: m.muac,
                    value: `${contact.muacCm}`,
                  });
                }
                if (contact.fundalHeightCm !== null) {
                  clinicMeasurements.push({
                    label: m.fundalHeight,
                    value: `${contact.fundalHeightCm}`,
                  });
                }
                if (contact.presentation) {
                  clinicMeasurements.push({
                    label: m.presentation,
                    value: contact.presentation,
                  });
                }
                if (contact.lie) {
                  clinicMeasurements.push({
                    label: m.lie,
                    value: contact.lie,
                  });
                }
                if (contact.fetalHeartRate !== null) {
                  clinicMeasurements.push({
                    label: m.fetalHeartRate,
                    value: `${contact.fetalHeartRate}`,
                  });
                }
                if (contact.fetalMovement !== null) {
                  clinicMeasurements.push({
                    label: m.fetalMovement,
                    value: contact.fetalMovement ? m.yes : m.no,
                  });
                }
                if (contact.pallorPresent !== null) {
                  clinicMeasurements.push({
                    label: m.pallor,
                    value: contact.pallorPresent
                      ? m.pallorPresent
                      : m.pallorAbsent,
                  });
                }
                if (contact.urinalysisDone !== null) {
                  clinicMeasurements.push({
                    label: m.urinalysis,
                    value: contact.urinalysisDone
                      ? m.urinalysisDone
                      : m.urinalysisNotDone,
                  });
                }
                if (
                  contact.urinalysisFindings &&
                  contact.urinalysisFindings.length > 0
                ) {
                  clinicMeasurements.push({
                    label: m.urinalysisFindings,
                    value: contact.urinalysisFindings
                      .map((code) => URINALYSIS_FINDING_LABELS[code])
                      .join(", "),
                  });
                }
                if (contact.opocusDone !== null) {
                  clinicMeasurements.push({
                    label: m.opocus,
                    value: contact.opocusDone ? m.opocusDone : m.opocusNotDone,
                  });
                }
                if (contact.phq2Score !== null) {
                  clinicMeasurements.push({
                    label: m.phq2Score,
                    value: `${contact.phq2Score} / 6`,
                  });
                }
              }

              const presentDangerSigns = contact.dangerSigns
                ? DANGER_SIGN_CODES.filter(
                    (code) => contact.dangerSigns?.[code] === "PRESENT",
                  )
                : [];
              const absentDangerSigns = contact.dangerSigns
                ? DANGER_SIGN_CODES.filter(
                    (code) => contact.dangerSigns?.[code] === "ABSENT",
                  )
                : [];

              return (
                <article
                  key={contact.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.contactPrefix}{" "}
                        {contact.contactNumber}
                      </h3>
                      <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {isClinic
                          ? en.pregnancy.detail.clinicAssessmentHeading
                          : en.pregnancy.detail.motherDiaryHeading}
                      </span>
                      <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.currentBadge}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {contact.contactDate}
                    </span>
                  </div>

                  {contact.nextVisitDate ? (
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {en.pregnancy.detail.nextVisitDateLabel}:{" "}
                      <strong className="font-semibold text-[var(--text-charcoal)]">
                        {contact.nextVisitDate}
                      </strong>
                    </p>
                  ) : null}

                  <div className="mt-3">
                    <ProvenancePills
                      origin={contact.origin}
                      authorName={contact.authorName}
                      clinicName={contact.clinicName}
                      verificationStatus={contact.verificationStatus}
                    />
                  </div>

                  {contact.correctionReason ? (
                    <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                      <strong className="font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.reasonPrefix}
                      </strong>{" "}
                      {contact.correctionReason}
                    </p>
                  ) : null}

                  {isClinic &&
                  (clinicMeasurements.length > 0 ||
                    contact.dangerSigns ||
                    contact.clinicalNotes ||
                    contact.referralNotes) ? (
                    <div className="mt-3 space-y-2.5 rounded-xl bg-[var(--surface-lilac)] p-3">
                      <p className="text-xs font-bold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.clinicMeasurementsHeading}
                      </p>
                      {clinicMeasurements.length > 0 ? (
                        <dl className="grid grid-cols-2 gap-2 text-xs">
                          {clinicMeasurements.map((item) => (
                            <div key={item.label}>
                              <dt className="font-medium text-[var(--brand-plum)]">
                                {item.label}
                              </dt>
                              <dd className="font-semibold text-[var(--text-charcoal)]">
                                {item.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : null}

                      {contact.phq2Score !== null && contact.phq2Score >= 3 ? (
                        <p className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-[var(--brand-plum)]">
                          {en.pregnancy.detail.measurements.phq2ReferralPrompt}
                        </p>
                      ) : null}

                      {contact.dangerSigns ? (
                        <div className="rounded-lg bg-white p-2.5 text-xs">
                          <p className="font-bold text-[var(--brand-plum)]">
                            {
                              en.pregnancy.detail.measurements
                                .dangerSignsHeading
                            }
                          </p>
                          {presentDangerSigns.length > 0 ? (
                            <p className="mt-1 text-[var(--text-charcoal)]">
                              <strong className="text-[var(--brand-plum)]">
                                {
                                  en.clinicClinical.ancFields.dangerSignStates
                                    .PRESENT
                                }
                                :
                              </strong>{" "}
                              {presentDangerSigns
                                .map((c) => DANGER_SIGN_LABELS[c])
                                .join(", ")}
                            </p>
                          ) : null}
                          {absentDangerSigns.length > 0 ? (
                            <p className="mt-1 text-[var(--text-muted)]">
                              <strong>
                                {
                                  en.clinicClinical.ancFields.dangerSignStates
                                    .ABSENT
                                }
                                :
                              </strong>{" "}
                              {absentDangerSigns
                                .map((c) => DANGER_SIGN_LABELS[c])
                                .join(", ")}
                            </p>
                          ) : null}
                          {contact.dangerSignsAction ? (
                            <p className="mt-1 text-[var(--text-charcoal)]">
                              <strong className="text-[var(--brand-plum)]">
                                {
                                  en.pregnancy.detail.measurements
                                    .dangerSignsAction
                                }
                                :
                              </strong>{" "}
                              {contact.dangerSignsAction}
                            </p>
                          ) : null}
                        </div>
                      ) : null}

                      {contact.clinicalNotes ? (
                        <p className="text-xs text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {en.pregnancy.detail.measurements.clinicalNotes}:
                          </strong>{" "}
                          {contact.clinicalNotes}
                        </p>
                      ) : null}

                      {contact.referralNotes ? (
                        <p className="text-xs text-[var(--text-charcoal)]">
                          <strong className="text-[var(--brand-plum)]">
                            {en.pregnancy.detail.measurements.referralNotes}:
                          </strong>{" "}
                          {contact.referralNotes}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {isClinic ? (
                    <>
                      <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                        {en.pregnancy.detail.clinicCorrectionNotice}
                      </p>
                      <ClinicCorrectionRequestControl
                        entryId={contact.entryId}
                        onSubmitted={(msg) => setStatusNotice(msg)}
                      />
                    </>
                  ) : null}

                  {!isClinic && isActive && !isCorrecting ? (
                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => openAncCorrection(contact)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
                      >
                        <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{en.pregnancy.detail.correctEntryButton}</span>
                      </button>
                    </div>
                  ) : null}

                  {!isClinic && isActive && isCorrecting ? (
                    <form
                      onSubmit={(event) =>
                        handleCorrectAncSubmit(event, contact.entryId)
                      }
                      noValidate
                      className="mt-4 space-y-3.5 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
                    >
                      <div aria-live="polite">
                        {corrError ? (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
                          >
                            <AlertCircle
                              className="mt-0.5 h-4 w-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{corrError}</span>
                          </div>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor={`corr-number-${contact.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.contactNumberLabel}
                        </label>
                        <select
                          id={`corr-number-${contact.entryId}`}
                          value={corrNumber}
                          onChange={(event) =>
                            setCorrNumber(Number(event.target.value))
                          }
                          className="mh-input mt-1"
                        >
                          {ANC_CONTACT_NUMBERS.map((num) => (
                            <option key={num} value={num}>
                              {en.pregnancy.detail.contactPrefix} {num}
                            </option>
                          ))}
                        </select>
                        {corrFieldErrors.contactNumber?.length ? (
                          <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                            {corrFieldErrors.contactNumber[0]}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor={`corr-date-${contact.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.contactDateLabel}
                        </label>
                        <input
                          id={`corr-date-${contact.entryId}`}
                          type="date"
                          required
                          value={corrDate}
                          onChange={(event) => setCorrDate(event.target.value)}
                          className="mh-input mt-1"
                        />
                        {corrFieldErrors.contactDate?.length ? (
                          <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                            {corrFieldErrors.contactDate[0]}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor={`corr-next-${contact.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.nextVisitDateLabel}
                        </label>
                        <input
                          id={`corr-next-${contact.entryId}`}
                          type="date"
                          value={corrNextVisitDate}
                          onChange={(event) =>
                            setCorrNextVisitDate(event.target.value)
                          }
                          className="mh-input mt-1"
                        />
                        {corrFieldErrors.nextVisitDate?.length ? (
                          <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                            {corrFieldErrors.nextVisitDate[0]}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor={`corr-reason-${contact.entryId}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.pregnancy.detail.correctionReasonLabel}
                        </label>
                        <input
                          id={`corr-reason-${contact.entryId}`}
                          type="text"
                          required
                          value={corrReason}
                          onChange={(event) =>
                            setCorrReason(event.target.value)
                          }
                          placeholder={
                            en.pregnancy.detail.correctionReasonPlaceholder
                          }
                          className="mh-input mt-1"
                        />
                        {corrFieldErrors.correctionReason?.length ? (
                          <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                            {corrFieldErrors.correctionReason[0]}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-col gap-2 sm:flex-row">
                        <button
                          type="submit"
                          disabled={corrSaving}
                          className="mh-btn-primary flex-1 text-xs"
                        >
                          {corrSaving
                            ? en.pregnancy.detail.savingCorrectionButton
                            : en.pregnancy.detail.saveCorrectionButton}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCorrectingEntryId(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                        >
                          {en.pregnancy.detail.cancelButton}
                        </button>
                      </div>
                    </form>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}

        {/* Superseded ANC History Disclosure */}
        {historyAnc.length > 0 ? (
          <div className="mt-5 border-t border-[#230A49]/10 pt-3">
            <button
              type="button"
              onClick={() => setShowAncHistory((prev) => !prev)}
              aria-expanded={showAncHistory}
              className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
            >
              {showAncHistory ? (
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              )}
              <span>
                {en.pregnancy.detail.previousVersionsHeading} ({historyAnc.length})
              </span>
            </button>

            {showAncHistory ? (
              <div className="mt-3 space-y-3">
                {historyAnc.map((contact) => (
                  <div
                    key={contact.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/70 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.contactPrefix}{" "}
                        {contact.contactNumber} · {contact.contactDate}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {en.pregnancy.detail.supersededBadge}
                      </span>
                    </div>
                    {contact.nextVisitDate ? (
                      <p className="mt-1 text-xs text-[var(--brand-plum)]">
                        {en.pregnancy.detail.nextVisitDateLabel}:{" "}
                        {contact.nextVisitDate}
                      </p>
                    ) : null}
                    <div className="mt-2.5">
                      <ProvenancePills
                        origin={contact.origin}
                        authorName={contact.authorName}
                        clinicName={contact.clinicName}
                        verificationStatus={contact.verificationStatus}
                      />
                    </div>
                    {contact.correctionReason ? (
                      <p className="mt-2 text-xs text-[var(--brand-plum)]">
                        <strong>{en.pregnancy.detail.reasonPrefix}</strong>{" "}
                        {contact.correctionReason}
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* Antenatal Investigations & Screening (Read-only Clinic Record) */}
      <AntenatalInvestigationsSection
        mode="mother"
        pregnancyId={pregnancy.id}
        items={antenatalInvestigations}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* O-POCUS Ultrasound Findings (Read-only Clinic Record) */}
      <OpocusFindingsSection
        mode="mother"
        pregnancyId={pregnancy.id}
        items={opocusFindings}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* Preventive Services & IFAS (Read-only Clinic Record) */}
      <PreventiveInterventionsSection
        mode="mother"
        pregnancyId={pregnancy.id}
        items={preventiveInterventions}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* Childbirth / Delivery Record & Maternal Postnatal Care (Read-only Clinic Record) */}
      <DeliveryAndPostnatalSection
        mode="mother"
        pregnancyId={pregnancy.id}
        deliveryRecords={deliveryRecords}
        maternalPostnatalVisits={maternalPostnatalVisits}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* Confidential Lab & Serology Results (Privacy-shielded opt-in; NEVER includes IPV) */}
      <MotherConfidentialSerologyDisclosure
        mode="pregnancy"
        targetId={pregnancy.id}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* End Pregnancy Record (Two-Step Confirmation) */}
      {isActive ? (
        <section className="mh-card-soft p-6">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.pregnancy.detail.closeSectionHeading}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.pregnancy.detail.closeSectionBody}
          </p>

          <div aria-live="polite" className="mt-3">
            {closeError ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{closeError}</span>
              </div>
            ) : null}
          </div>

          {!confirmCloseOpen ? (
            <div className="mt-4">
              <button
                type="button"
                onClick={() => {
                  setCloseError(null);
                  setConfirmCloseOpen(true);
                }}
                className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
              >
                {en.pregnancy.detail.closeTriggerButton}
              </button>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
              <h3 className="text-sm font-bold text-[var(--status-error-ink)]">
                {en.pregnancy.detail.closeConfirmHeading}
              </h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[var(--status-error-ink)]">
                {en.pregnancy.detail.closeConfirmPoints.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
              <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  disabled={closing}
                  onClick={handleClosePregnancy}
                  className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#991B1B] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {closing
                    ? en.pregnancy.detail.closingButton
                    : en.pregnancy.detail.closeConfirmButton}
                </button>
                <button
                  type="button"
                  disabled={closing}
                  onClick={() => setConfirmCloseOpen(false)}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                >
                  {en.pregnancy.detail.cancelButton}
                </button>
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
