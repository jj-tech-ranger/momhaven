"use client";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  PencilLine,
  Plus,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { ChildPostnatalSection } from "@/components/ChildPostnatalSection";
import {
  ClinicCorrectionRequestControl,
  ProvenancePills,
} from "@/components/ClinicalProvenanceControls";
import { GrowthPlot, type GrowthPlotPoint } from "@/components/GrowthPlot";
import { MotherConfidentialSerologyDisclosure } from "@/components/MotherConfidentialSerologyDisclosure";
import type {
  ChildSex,
  ChildState,
  ImmunizationAntigen,
  RecordOrigin,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { SerializedChildPostnatalVisit } from "@/lib/phase3-handbook";
import type { VerificationStatus } from "@/lib/pregnancy";

export interface SerializedChildOverview {
  id: string;
  storedState: ChildState;
  effectiveState: ChildState;
  fullName: string | null;
  sex: ChildSex;
  dateOfBirth: string;
  dateFirstSeen: string | null;
  birthWeightG: number | null;
  birthLengthCm: number | null;
  elapsedAgeLabel: string;
}

export interface SerializedChildLifecycleItem {
  id: string;
  entryId?: string | null;
  state: ChildState;
  effectiveDate: string;
  isCurrent: boolean;
  origin: RecordOrigin | null;
  authorName: string | null;
  clinicName: string | null;
  verificationStatus: VerificationStatus | null;
}

export interface SerializedChildImmunization {
  id: string;
  entryId: string;
  antigen: ImmunizationAntigen;
  doseLabel: string;
  dateGiven: string;
  nextVisitDate: string | null;
  isCurrent?: boolean;
  predecessorEntryId?: string | null;
  correctionReason?: string | null;
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
}

interface ChildDetailClientProps {
  child: SerializedChildOverview;
  lifecycleHistory: ReadonlyArray<SerializedChildLifecycleItem>;
  immunizations: ReadonlyArray<SerializedChildImmunization>;
  growthMeasurements: ReadonlyArray<GrowthPlotPoint>;
  childPostnatalVisits?: ReadonlyArray<SerializedChildPostnatalVisit>;
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

type DetailTab = "immunizations" | "growth" | "history";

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

function MotherImmunizationCorrectionControl({
  imm,
  onSaved,
}: {
  imm: SerializedChildImmunization;
  onSaved: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [antigen, setAntigen] = useState<ImmunizationAntigen>(imm.antigen);
  const [doseLabel, setDoseLabel] = useState(imm.doseLabel);
  const [dateGiven, setDateGiven] = useState(imm.dateGiven);
  const [nextVisitDate, setNextVisitDate] = useState(imm.nextVisitDate ?? "");
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/mother/entries/${imm.entryId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: correctionReason.trim(),
            payload: {
              antigen,
              doseLabel: doseLabel.trim(),
              dateGiven: dateGiven.trim(),
              nextVisitDate:
                nextVisitDate.trim().length > 0 ? nextVisitDate.trim() : null,
            },
          }),
        },
      );

      if (response.ok) {
        setOpen(false);
        setCorrectionReason("");
        onSaved(en.childDetail.correctOwnSavedNotice);
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setError(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setAntigen(imm.antigen);
            setDoseLabel(imm.doseLabel);
            setDateGiven(imm.dateGiven);
            setNextVisitDate(imm.nextVisitDate ?? "");
            setCorrectionReason("");
            setError(null);
            setOpen(true);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
        >
          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{en.childDetail.correctOwnButton}</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5"
        >
          <p className="text-xs font-bold text-[var(--brand-plum)]">
            {en.childDetail.correctOwnHeading}
          </p>
          <div aria-live="polite">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`corr-imm-antigen-${imm.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.immunizations.antigenLabel}
              </label>
              <select
                id={`corr-imm-antigen-${imm.entryId}`}
                value={antigen}
                onChange={(e) =>
                  setAntigen(e.target.value as ImmunizationAntigen)
                }
                className="mh-input mt-1"
              >
                {ALLOWED_ANTIGEN_OPTIONS.map((item) => (
                  <option key={item} value={item}>
                    {en.childDetail.antigens[item]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor={`corr-imm-dose-${imm.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.immunizations.doseLabel}
              </label>
              <input
                id={`corr-imm-dose-${imm.entryId}`}
                type="text"
                required
                value={doseLabel}
                onChange={(e) => setDoseLabel(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`corr-imm-date-${imm.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.immunizations.dateGivenLabel}
              </label>
              <input
                id={`corr-imm-date-${imm.entryId}`}
                type="date"
                required
                value={dateGiven}
                onChange={(e) => setDateGiven(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`corr-imm-next-${imm.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.immunizations.nextVisitLabel}
              </label>
              <input
                id={`corr-imm-next-${imm.entryId}`}
                type="date"
                value={nextVisitDate}
                onChange={(e) => setNextVisitDate(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`corr-imm-reason-${imm.entryId}`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {en.childDetail.correctOwnReasonLabel}
            </label>
            <input
              id={`corr-imm-reason-${imm.entryId}`}
              type="text"
              required
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder={en.childDetail.correctOwnReasonPlaceholder}
              className="mh-input mt-1"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary text-xs"
            >
              {saving
                ? en.childDetail.correctOwnSavingButton
                : en.childDetail.correctOwnSaveButton}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              {en.childDetail.correctOwnCancelButton}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function MotherGrowthCorrectionControl({
  point,
  onSaved,
}: {
  point: GrowthPlotPoint;
  onSaved: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [measuredDate, setMeasuredDate] = useState(point.measuredDate);
  const [weightKg, setWeightKg] = useState(
    point.weightKg !== null ? String(point.weightKg) : "",
  );
  const [lengthHeightCm, setLengthHeightCm] = useState(
    point.lengthHeightCm !== null ? String(point.lengthHeightCm) : "",
  );
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const parsedWeight =
        weightKg.trim().length > 0 ? Number(weightKg.trim()) : null;
      const parsedLength =
        lengthHeightCm.trim().length > 0 ? Number(lengthHeightCm.trim()) : null;

      const response = await fetch(
        `/api/mother/entries/${point.entryId}/correct`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            correctionReason: correctionReason.trim(),
            payload: {
              measuredDate: measuredDate.trim(),
              weightKg:
                parsedWeight !== null && Number.isFinite(parsedWeight)
                  ? parsedWeight
                  : null,
              lengthHeightCm:
                parsedLength !== null && Number.isFinite(parsedLength)
                  ? parsedLength
                  : null,
            },
          }),
        },
      );

      if (response.ok) {
        setOpen(false);
        setCorrectionReason("");
        onSaved(en.childDetail.correctOwnSavedNotice);
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setError(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setMeasuredDate(point.measuredDate);
            setWeightKg(point.weightKg !== null ? String(point.weightKg) : "");
            setLengthHeightCm(
              point.lengthHeightCm !== null ? String(point.lengthHeightCm) : "",
            );
            setCorrectionReason("");
            setError(null);
            setOpen(true);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
        >
          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{en.childDetail.correctOwnButton}</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5"
        >
          <p className="text-xs font-bold text-[var(--brand-plum)]">
            {en.childDetail.correctOwnHeading}
          </p>
          <div aria-live="polite">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor={`corr-growth-date-${point.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.growth.measuredDateLabel}
              </label>
              <input
                id={`corr-growth-date-${point.entryId}`}
                type="date"
                required
                value={measuredDate}
                onChange={(e) => setMeasuredDate(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`corr-growth-weight-${point.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.growth.colWeight}
              </label>
              <input
                id={`corr-growth-weight-${point.entryId}`}
                type="number"
                inputMode="decimal"
                min="0.1"
                max="60"
                step="0.01"
                value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
            <div>
              <label
                htmlFor={`corr-growth-length-${point.entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.growth.colLength}
              </label>
              <input
                id={`corr-growth-length-${point.entryId}`}
                type="number"
                inputMode="decimal"
                min="10"
                max="160"
                step="0.1"
                value={lengthHeightCm}
                onChange={(e) => setLengthHeightCm(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`corr-growth-reason-${point.entryId}`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {en.childDetail.correctOwnReasonLabel}
            </label>
            <input
              id={`corr-growth-reason-${point.entryId}`}
              type="text"
              required
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder={en.childDetail.correctOwnReasonPlaceholder}
              className="mh-input mt-1"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary text-xs"
            >
              {saving
                ? en.childDetail.correctOwnSavingButton
                : en.childDetail.correctOwnSaveButton}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              {en.childDetail.correctOwnCancelButton}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

function MotherLifecycleCorrectionControl({
  item,
  entryId,
  onSaved,
}: {
  item: SerializedChildLifecycleItem;
  entryId: string;
  onSaved: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"ACTIVE" | "DECEASED">(
    item.state === "DECEASED" ? "ACTIVE" : "DECEASED",
  );
  const [effectiveDate, setEffectiveDate] = useState(item.effectiveDate);
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError(null);

    try {
      const response = await fetch(`/api/mother/entries/${entryId}/correct`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          correctionReason: correctionReason.trim(),
          payload: {
            state,
            effectiveDate: effectiveDate.trim(),
          },
        }),
      });

      if (response.ok) {
        setOpen(false);
        setCorrectionReason("");
        onSaved(en.childDetail.correctOwnSavedNotice);
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setError(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setState(item.state === "DECEASED" ? "ACTIVE" : "DECEASED");
            setEffectiveDate(item.effectiveDate);
            setCorrectionReason("");
            setError(null);
            setOpen(true);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
        >
          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{en.childDetail.correctOwnButton}</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5"
        >
          <p className="text-xs font-bold text-[var(--brand-plum)]">
            {en.childDetail.correctOwnHeading}
          </p>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            {en.childDetail.correctOwnReversalNote}
          </p>
          <div aria-live="polite">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`corr-life-state-${entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.correctOwnStateLabel}
              </label>
              <select
                id={`corr-life-state-${entryId}`}
                value={state}
                onChange={(e) =>
                  setState(e.target.value as "ACTIVE" | "DECEASED")
                }
                className="mh-input mt-1"
              >
                <option value="ACTIVE">{en.children.states.ACTIVE}</option>
                <option value="DECEASED">{en.children.states.DECEASED}</option>
              </select>
            </div>
            <div>
              <label
                htmlFor={`corr-life-date-${entryId}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.childDetail.correctOwnEffectiveDateLabel}
              </label>
              <input
                id={`corr-life-date-${entryId}`}
                type="date"
                required
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`corr-life-reason-${entryId}`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {en.childDetail.correctOwnReasonLabel}
            </label>
            <input
              id={`corr-life-reason-${entryId}`}
              type="text"
              required
              value={correctionReason}
              onChange={(e) => setCorrectionReason(e.target.value)}
              placeholder={en.childDetail.correctOwnReasonPlaceholder}
              className="mh-input mt-1"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary text-xs"
            >
              {saving
                ? en.childDetail.correctOwnSavingButton
                : en.childDetail.correctOwnSaveButton}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              {en.childDetail.correctOwnCancelButton}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function ChildDetailClient({
  child,
  lifecycleHistory,
  immunizations,
  growthMeasurements,
  childPostnatalVisits = [],
}: ChildDetailClientProps) {
  const router = useRouter();
  const isActive = child.effectiveState === "ACTIVE";
  const isTrackingEnded = child.effectiveState === "TRACKING_ENDED";
  const isDeceased = child.effectiveState === "DECEASED";

  const [activeTab, setActiveTab] = useState<DetailTab>("immunizations");
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [showSupersededImm, setShowSupersededImm] = useState(false);
  const [showSupersededGrowth, setShowSupersededGrowth] = useState(false);

  const currentImmunizations = immunizations.filter(
    (imm) => imm.isCurrent !== false,
  );
  const supersededImmunizations = immunizations.filter(
    (imm) => imm.isCurrent === false,
  );
  const currentGrowthMeasurements = growthMeasurements.filter(
    (m) => m.isCurrent !== false,
  );
  const supersededGrowthMeasurements = growthMeasurements.filter(
    (m) => m.isCurrent === false,
  );

  const immReasonByPredecessorId = new Map<string, string>();
  for (const imm of immunizations) {
    if (imm.predecessorEntryId && imm.correctionReason) {
      immReasonByPredecessorId.set(imm.predecessorEntryId, imm.correctionReason);
    }
  }

  const growthReasonByPredecessorId = new Map<string, string>();
  for (const m of growthMeasurements) {
    if (m.predecessorEntryId && m.correctionReason) {
      growthReasonByPredecessorId.set(m.predecessorEntryId, m.correctionReason);
    }
  }

  // Add immunization form state
  const [showImmForm, setShowImmForm] = useState(false);
  const [antigen, setAntigen] = useState<ImmunizationAntigen>("BCG");
  const [doseLabel, setDoseLabel] = useState("");
  const [dateGiven, setDateGiven] = useState("");
  const [nextVisitDate, setNextVisitDate] = useState("");
  const [immSaving, setImmSaving] = useState(false);
  const [immError, setImmError] = useState<string | null>(null);
  const [immFieldErrors, setImmFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Add growth form state
  const [showGrowthForm, setShowGrowthForm] = useState(false);
  const [measuredDate, setMeasuredDate] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [lengthHeightCm, setLengthHeightCm] = useState("");
  const [growthSaving, setGrowthSaving] = useState(false);
  const [growthError, setGrowthError] = useState<string | null>(null);
  const [growthFieldErrors, setGrowthFieldErrors] = useState<
    Record<string, string[]>
  >({});

  // Two-step record child's death state
  const [confirmDeathOpen, setConfirmDeathOpen] = useState(false);
  const [deathDate, setDeathDate] = useState("");
  const [deathSaving, setDeathSaving] = useState(false);
  const [deathError, setDeathError] = useState<string | null>(null);
  const [deathFieldErrors, setDeathFieldErrors] = useState<
    Record<string, string[]>
  >({});

  async function handleImmSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (immSaving) {
      return;
    }

    setImmSaving(true);
    setImmError(null);
    setImmFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/children/${child.id}/immunizations`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          antigen,
          doseLabel: doseLabel.trim(),
          dateGiven: dateGiven.trim(),
          nextVisitDate:
            nextVisitDate.trim().length > 0 ? nextVisitDate.trim() : null,
        }),
      });

      if (response.ok) {
        setShowImmForm(false);
        setDoseLabel("");
        setDateGiven("");
        setNextVisitDate("");
        setStatusNotice(en.childDetail.immunizations.savedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setImmError(payload?.error?.message ?? en.common.unexpectedError);
      setImmFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setImmError(en.common.networkError);
    } finally {
      setImmSaving(false);
    }
  }

  async function handleGrowthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (growthSaving) {
      return;
    }

    setGrowthSaving(true);
    setGrowthError(null);
    setGrowthFieldErrors({});
    setStatusNotice(null);

    try {
      const parsedWeight =
        weightKg.trim().length > 0 ? Number(weightKg.trim()) : null;
      const parsedLength =
        lengthHeightCm.trim().length > 0 ? Number(lengthHeightCm.trim()) : null;

      const response = await fetch(`/api/children/${child.id}/growth`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          measuredDate: measuredDate.trim(),
          weightKg:
            parsedWeight !== null && Number.isFinite(parsedWeight)
              ? parsedWeight
              : null,
          lengthHeightCm:
            parsedLength !== null && Number.isFinite(parsedLength)
              ? parsedLength
              : null,
        }),
      });

      if (response.ok) {
        setShowGrowthForm(false);
        setMeasuredDate("");
        setWeightKg("");
        setLengthHeightCm("");
        setStatusNotice(en.childDetail.growth.savedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setGrowthError(payload?.error?.message ?? en.common.unexpectedError);
      setGrowthFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setGrowthError(en.common.networkError);
    } finally {
      setGrowthSaving(false);
    }
  }

  async function handleDeathSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (deathSaving) {
      return;
    }

    setDeathSaving(true);
    setDeathError(null);
    setDeathFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/children/${child.id}/death`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          effectiveDate: deathDate.trim(),
        }),
      });

      if (response.ok) {
        setConfirmDeathOpen(false);
        setDeathDate("");
        setStatusNotice(en.childDetail.lifecycle.deathSavedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setDeathError(payload?.error?.message ?? en.common.unexpectedError);
      setDeathFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setDeathError(en.common.networkError);
    } finally {
      setDeathSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/children"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.childDetail.backToChildren}</span>
      </Link>

      {/* Top Overview Card */}
      <section className="mh-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {child.fullName ?? en.children.unnamedChild}
          </h1>
          <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
              isActive
                ? "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                : "bg-[var(--surface-lilac)] text-[var(--brand-plum)]"
            }`}
          >
            {en.children.states[child.effectiveState]}
          </span>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="font-medium text-[var(--text-muted)]">
              {en.childDetail.dobLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {child.dateOfBirth}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-[var(--text-muted)]">
              {en.childDetail.sexLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
              {en.birth.sexOptions[child.sex]}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="font-medium text-[var(--text-muted)]">
              {en.childDetail.elapsedAgeLabel}
            </dt>
            <dd className="mt-0.5 font-semibold text-[var(--brand-plum)]">
              {child.elapsedAgeLabel}
            </dd>
          </div>
          {child.birthWeightG !== null ? (
            <div>
              <dt className="font-medium text-[var(--text-muted)]">
                {en.childDetail.birthWeightLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                {child.birthWeightG} g
              </dd>
            </div>
          ) : null}
          {child.birthLengthCm !== null ? (
            <div>
              <dt className="font-medium text-[var(--text-muted)]">
                {en.childDetail.birthLengthLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                {child.birthLengthCm} cm
              </dd>
            </div>
          ) : null}
          {child.dateFirstSeen ? (
            <div className="col-span-2">
              <dt className="font-medium text-[var(--text-muted)]">
                {en.childDetail.firstSeenLabel}
              </dt>
              <dd className="mt-0.5 font-semibold text-[var(--text-charcoal)]">
                {child.dateFirstSeen}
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

      {/* Section Tabs */}
      <div
        role="tablist"
        aria-label={en.childDetail.tabs.ariaLabel}
        className="grid grid-cols-3 gap-1.5 rounded-full bg-[var(--surface-lilac)] p-1.5"
      >
        {(
          [
            {
              id: "immunizations" as const,
              label: `${en.childDetail.tabs.immunizations} (${currentImmunizations.length})`,
            },
            {
              id: "growth" as const,
              label: `${en.childDetail.tabs.growth} (${currentGrowthMeasurements.length})`,
            },
            {
              id: "history" as const,
              label: en.childDetail.tabs.history,
            },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              id={`tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`panel-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-10 rounded-full px-2.5 py-2 text-xs font-semibold transition-colors ${
                selected
                  ? "bg-[var(--brand-purple)] text-white shadow-sm"
                  : "text-[var(--brand-plum)] hover:bg-white/70"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Immunizations Panel */}
      {activeTab === "immunizations" ? (
        <section
          id="panel-immunizations"
          role="tabpanel"
          aria-labelledby="tab-immunizations"
          className="mh-card p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                {en.childDetail.immunizations.heading}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.childDetail.immunizations.subtitle}
              </p>
            </div>

            {isActive && !showImmForm ? (
              <button
                type="button"
                onClick={() => {
                  setImmError(null);
                  setImmFieldErrors({});
                  setShowImmForm(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-royal)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{en.childDetail.immunizations.addButton}</span>
              </button>
            ) : null}
          </div>

          {isActive && showImmForm ? (
            <form
              onSubmit={handleImmSubmit}
              noValidate
              className="mt-5 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
            >
              <div aria-live="polite">
                {immError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{immError}</span>
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="imm-antigen"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.antigenLabel}
                </label>
                <select
                  id="imm-antigen"
                  value={antigen}
                  onChange={(event) =>
                    setAntigen(event.target.value as ImmunizationAntigen)
                  }
                  aria-invalid={Boolean(immFieldErrors.antigen?.length)}
                  className="mh-input mt-1.5"
                >
                  {ALLOWED_ANTIGEN_OPTIONS.map((item) => (
                    <option key={item} value={item}>
                      {en.childDetail.antigens[item]}
                    </option>
                  ))}
                </select>
                {immFieldErrors.antigen?.length ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                    {immFieldErrors.antigen[0]}
                  </p>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="imm-dose"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.immunizations.doseLabel}
                </label>
                <input
                  id="imm-dose"
                  type="text"
                  required
                  value={doseLabel}
                  onChange={(event) => setDoseLabel(event.target.value)}
                  placeholder={en.childDetail.immunizations.dosePlaceholder}
                  aria-invalid={Boolean(immFieldErrors.doseLabel?.length)}
                  className="mh-input mt-1.5"
                />
                {immFieldErrors.doseLabel?.length ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                    {immFieldErrors.doseLabel[0]}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="imm-date"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.childDetail.immunizations.dateGivenLabel}
                  </label>
                  <input
                    id="imm-date"
                    type="date"
                    required
                    value={dateGiven}
                    onChange={(event) => setDateGiven(event.target.value)}
                    aria-invalid={Boolean(immFieldErrors.dateGiven?.length)}
                    className="mh-input mt-1.5"
                  />
                  {immFieldErrors.dateGiven?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {immFieldErrors.dateGiven[0]}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="imm-next-visit"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.childDetail.immunizations.nextVisitLabel}
                  </label>
                  <input
                    id="imm-next-visit"
                    type="date"
                    value={nextVisitDate}
                    onChange={(event) => setNextVisitDate(event.target.value)}
                    aria-invalid={Boolean(immFieldErrors.nextVisitDate?.length)}
                    className="mh-input mt-1.5"
                  />
                  {immFieldErrors.nextVisitDate?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {immFieldErrors.nextVisitDate[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="submit"
                  disabled={immSaving}
                  className="mh-btn-primary flex-1 text-sm"
                >
                  {immSaving
                    ? en.childDetail.immunizations.savingButton
                    : en.childDetail.immunizations.saveButton}
                </button>
                <button
                  type="button"
                  onClick={() => setShowImmForm(false)}
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                >
                  {en.childDetail.immunizations.cancelButton}
                </button>
              </div>
            </form>
          ) : null}

          {immunizations.length === 0 ? (
            <div className="mt-5 rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-5 text-center">
              <p className="text-sm font-semibold text-[var(--brand-plum)]">
                {en.childDetail.immunizations.emptyTitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.childDetail.immunizations.emptyBody}
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3.5">
              {currentImmunizations.map((imm) => (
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
                      <strong className="font-semibold text-[var(--text-charcoal)]">
                        {imm.nextVisitDate}
                      </strong>
                    </p>
                  ) : null}

                  <div className="mt-3">
                    <ProvenancePills
                      origin={imm.origin}
                      authorName={imm.authorName}
                      clinicName={imm.clinicName}
                      verificationStatus={imm.verificationStatus}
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

                  {imm.origin === "CLINIC_RECORDED" ? (
                    <ClinicCorrectionRequestControl
                      entryId={imm.entryId}
                      onSubmitted={(msg) => setStatusNotice(msg)}
                    />
                  ) : imm.origin === "MOTHER_REPORTED" ? (
                    <MotherImmunizationCorrectionControl
                      imm={imm}
                      onSaved={(msg) => {
                        setStatusNotice(msg);
                        router.refresh();
                      }}
                    />
                  ) : null}
                </article>
              ))}

              {supersededImmunizations.length > 0 ? (
                <div className="border-t border-[#230A49]/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowSupersededImm((prev) => !prev)}
                    aria-expanded={showSupersededImm}
                    className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
                  >
                    {showSupersededImm ? (
                      <ChevronUp className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>
                      {showSupersededImm
                        ? en.childDetail.hideSupersededImmButton
                        : `${en.childDetail.showSupersededImmButton} (${supersededImmunizations.length})`}
                    </span>
                  </button>

                  {showSupersededImm ? (
                    <div className="mt-3 space-y-2.5">
                      {supersededImmunizations.map((imm) => {
                        const reason =
                          immReasonByPredecessorId.get(imm.entryId) ??
                          imm.correctionReason;
                        return (
                          <article
                            key={imm.entryId}
                            className="rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-4 opacity-80"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-semibold text-[var(--brand-plum)]">
                                  {en.childDetail.antigens[imm.antigen]} ·{" "}
                                  {imm.doseLabel}
                                </h3>
                                <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                                  {en.childDetail.supersededBadge}
                                </span>
                              </div>
                              <span className="text-xs font-medium text-[var(--text-muted)]">
                                {imm.dateGiven}
                              </span>
                            </div>

                            <div className="mt-2.5">
                              <ProvenancePills
                                origin={imm.origin}
                                authorName={imm.authorName}
                                clinicName={imm.clinicName}
                                verificationStatus={imm.verificationStatus}
                              />
                            </div>

                            {reason ? (
                              <p className="mt-2 text-xs text-[var(--text-muted)]">
                                <strong className="font-semibold text-[var(--brand-plum)]">
                                  {en.pregnancy.detail.reasonPrefix}
                                </strong>{" "}
                                {reason}
                              </p>
                            ) : null}
                          </article>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          )}
        </section>
      ) : null}

      {/* Growth (Plot-Only) Panel */}
      {activeTab === "growth" ? (
        <section
          id="panel-growth"
          role="tabpanel"
          aria-labelledby="tab-growth"
          className="mh-card p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                {en.childDetail.growth.heading}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                {en.childDetail.growth.subtitle}
              </p>
            </div>

            {isActive && !showGrowthForm ? (
              <button
                type="button"
                onClick={() => {
                  setGrowthError(null);
                  setGrowthFieldErrors({});
                  setShowGrowthForm(true);
                }}
                className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[var(--brand-royal)]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{en.childDetail.growth.addButton}</span>
              </button>
            ) : null}
          </div>

          {isActive && showGrowthForm ? (
            <form
              onSubmit={handleGrowthSubmit}
              noValidate
              className="mt-5 space-y-4 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
            >
              <div aria-live="polite">
                {growthError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
                  >
                    <AlertCircle
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{growthError}</span>
                  </div>
                ) : null}
              </div>

              <div>
                <label
                  htmlFor="growth-date"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.childDetail.growth.measuredDateLabel}
                </label>
                <input
                  id="growth-date"
                  type="date"
                  required
                  value={measuredDate}
                  onChange={(event) => setMeasuredDate(event.target.value)}
                  aria-invalid={Boolean(growthFieldErrors.measuredDate?.length)}
                  className="mh-input mt-1.5"
                />
                {growthFieldErrors.measuredDate?.length ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                    {growthFieldErrors.measuredDate[0]}
                  </p>
                ) : null}
              </div>

              <p className="text-xs font-medium text-[var(--brand-plum)]">
                {en.childDetail.growth.atLeastOneHint}
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="growth-weight"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.childDetail.growth.weightLabel}
                  </label>
                  <input
                    id="growth-weight"
                    type="number"
                    inputMode="decimal"
                    min="0.1"
                    max="60"
                    step="0.01"
                    value={weightKg}
                    onChange={(event) => setWeightKg(event.target.value)}
                    placeholder={en.childDetail.growth.weightPlaceholder}
                    aria-invalid={Boolean(growthFieldErrors.weightKg?.length)}
                    className="mh-input mt-1.5"
                  />
                  {growthFieldErrors.weightKg?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {growthFieldErrors.weightKg[0]}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="growth-length"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.childDetail.growth.lengthLabel}
                  </label>
                  <input
                    id="growth-length"
                    type="number"
                    inputMode="decimal"
                    min="10"
                    max="160"
                    step="0.1"
                    value={lengthHeightCm}
                    onChange={(event) => setLengthHeightCm(event.target.value)}
                    placeholder={en.childDetail.growth.lengthPlaceholder}
                    aria-invalid={Boolean(
                      growthFieldErrors.lengthHeightCm?.length,
                    )}
                    className="mh-input mt-1.5"
                  />
                  {growthFieldErrors.lengthHeightCm?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {growthFieldErrors.lengthHeightCm[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="submit"
                  disabled={growthSaving}
                  className="mh-btn-primary flex-1 text-sm"
                >
                  {growthSaving
                    ? en.childDetail.growth.savingButton
                    : en.childDetail.growth.saveButton}
                </button>
                <button
                  type="button"
                  onClick={() => setShowGrowthForm(false)}
                  className="inline-flex min-h-12 items-center justify-center rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                >
                  {en.childDetail.growth.cancelButton}
                </button>
              </div>
            </form>
          ) : null}

          <div className="mt-5">
            {growthMeasurements.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-5 text-center">
                <p className="text-sm font-semibold text-[var(--brand-plum)]">
                  {en.childDetail.growth.emptyTitle}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  {en.childDetail.growth.emptyBody}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <GrowthPlot points={growthMeasurements} />

                {currentGrowthMeasurements.length > 0 ? (
                  <div className="space-y-2.5 pt-1">
                    {currentGrowthMeasurements.map((m) => (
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
                        <div className="mt-2">
                          <ProvenancePills
                            origin={m.origin}
                            authorName={m.authorName}
                            clinicName={m.clinicName}
                            verificationStatus={m.verificationStatus}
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
                        {m.origin === "CLINIC_RECORDED" ? (
                          <ClinicCorrectionRequestControl
                            entryId={m.entryId}
                            onSubmitted={(msg) => setStatusNotice(msg)}
                          />
                        ) : m.origin === "MOTHER_REPORTED" ? (
                          <MotherGrowthCorrectionControl
                            point={m}
                            onSaved={(msg) => {
                              setStatusNotice(msg);
                              router.refresh();
                            }}
                          />
                        ) : null}
                      </article>
                    ))}
                  </div>
                ) : null}

                {supersededGrowthMeasurements.length > 0 ? (
                  <div className="border-t border-[#230A49]/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setShowSupersededGrowth((prev) => !prev)}
                      aria-expanded={showSupersededGrowth}
                      className="inline-flex min-h-9 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
                    >
                      {showSupersededGrowth ? (
                        <ChevronUp className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {showSupersededGrowth
                          ? en.childDetail.hideSupersededGrowthButton
                          : `${en.childDetail.showSupersededGrowthButton} (${supersededGrowthMeasurements.length})`}
                      </span>
                    </button>

                    {showSupersededGrowth ? (
                      <div className="mt-3 space-y-2.5">
                        {supersededGrowthMeasurements.map((m) => {
                          const reason =
                            growthReasonByPredecessorId.get(m.entryId) ??
                            m.correctionReason;
                          return (
                            <article
                              key={m.entryId}
                              className="rounded-2xl border border-dashed border-[#230A49]/15 bg-[var(--surface-lilac)]/50 p-4 opacity-80"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-[var(--brand-plum)]">
                                    {m.measuredDate} ({m.elapsedAgeLabel})
                                  </span>
                                  <span className="inline-flex items-center rounded-full border border-[#230A49]/15 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-muted)]">
                                    {en.childDetail.supersededBadge}
                                  </span>
                                </div>
                                <span className="font-medium text-[var(--text-muted)]">
                                  {m.weightKg !== null
                                    ? `${m.weightKg} kg`
                                    : "—"}{" "}
                                  ·{" "}
                                  {m.lengthHeightCm !== null
                                    ? `${m.lengthHeightCm} cm`
                                    : "—"}
                                </span>
                              </div>
                              <div className="mt-2">
                                <ProvenancePills
                                  origin={m.origin}
                                  authorName={m.authorName}
                                  clinicName={m.clinicName}
                                  verificationStatus={m.verificationStatus}
                                />
                              </div>
                              {reason ? (
                                <p className="mt-2 text-xs text-[var(--text-muted)]">
                                  <strong className="font-semibold text-[var(--brand-plum)]">
                                    {en.pregnancy.detail.reasonPrefix}
                                  </strong>{" "}
                                  {reason}
                                </p>
                              ) : null}
                            </article>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* Lifecycle & History Panel */}
      {activeTab === "history" ? (
        <div
          id="panel-history"
          role="tabpanel"
          aria-labelledby="tab-history"
          className="space-y-5"
        >
          <section className="mh-card p-6">
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.childDetail.lifecycle.heading}
            </h2>
            <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
              {en.childDetail.lifecycle.subtitle}
            </p>

            <div className="mt-4 space-y-3">
              {lifecycleHistory.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.children.states[item.state]}
                    </span>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {en.childDetail.lifecycle.effectiveDatePrefix}:{" "}
                      {item.effectiveDate}
                    </span>
                  </div>

                  {item.origin &&
                  item.authorName &&
                  item.verificationStatus ? (
                    <div className="mt-3">
                      <ProvenancePills
                        origin={item.origin}
                        authorName={item.authorName}
                        clinicName={item.clinicName}
                        verificationStatus={item.verificationStatus}
                      />
                    </div>
                  ) : null}
                  {item.origin === "CLINIC_RECORDED" && item.entryId ? (
                    <ClinicCorrectionRequestControl
                      entryId={item.entryId}
                      onSubmitted={(msg) => setStatusNotice(msg)}
                    />
                  ) : item.origin === "MOTHER_REPORTED" &&
                    item.isCurrent &&
                    item.entryId ? (
                    <MotherLifecycleCorrectionControl
                      item={item}
                      entryId={item.entryId}
                      onSaved={(msg) => {
                        setStatusNotice(msg);
                        router.refresh();
                      }}
                    />
                  ) : null}
                </article>
              ))}
            </div>
          </section>

          {!isDeceased ? (
            <section className="mh-card-soft p-6">
              <h2 className="text-base font-bold text-[var(--brand-plum)]">
                {en.childDetail.lifecycle.deathSectionHeading}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.childDetail.lifecycle.deathSectionBody}
              </p>

              {!confirmDeathOpen ? (
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setDeathError(null);
                      setDeathFieldErrors({});
                      setConfirmDeathOpen(true);
                    }}
                    className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#230A49]/20 bg-white px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
                  >
                    {en.childDetail.lifecycle.deathTriggerButton}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={handleDeathSubmit}
                  noValidate
                  className="mt-4 space-y-4 rounded-2xl border border-[#230A49]/15 bg-white p-4"
                >
                  <div>
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {en.childDetail.lifecycle.deathConfirmHeading}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {en.childDetail.lifecycle.deathConfirmBody}
                    </p>
                  </div>

                  <div aria-live="polite">
                    {deathError ? (
                      <div
                        role="alert"
                        className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
                      >
                        <AlertCircle
                          className="mt-0.5 h-4 w-4 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{deathError}</span>
                      </div>
                    ) : null}
                  </div>

                  <div>
                    <label
                      htmlFor="child-death-date"
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.childDetail.lifecycle.deathDateLabel}
                    </label>
                    <input
                      id="child-death-date"
                      type="date"
                      required
                      value={deathDate}
                      onChange={(event) => setDeathDate(event.target.value)}
                      aria-invalid={Boolean(
                        deathFieldErrors.effectiveDate?.length,
                      )}
                      className="mh-input mt-1"
                    />
                    {deathFieldErrors.effectiveDate?.length ? (
                      <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                        {deathFieldErrors.effectiveDate[0]}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="submit"
                      disabled={deathSaving}
                      className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[var(--brand-plum)] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-royal)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {deathSaving
                        ? en.childDetail.lifecycle.deathSavingButton
                        : en.childDetail.lifecycle.deathConfirmButton}
                    </button>
                    <button
                      type="button"
                      disabled={deathSaving}
                      onClick={() => setConfirmDeathOpen(false)}
                      className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-5 py-2.5 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                    >
                      {en.childDetail.lifecycle.cancelButton}
                    </button>
                  </div>
                </form>
              )}
            </section>
          ) : null}
        </div>
      ) : null}

      {/* Baby Postnatal Care (Read-only Clinic Record) */}
      <ChildPostnatalSection
        mode="mother"
        childId={child.id}
        items={childPostnatalVisits}
        onNotice={(msg) => setStatusNotice(msg)}
      />

      {/* Confidential Infant Lab / EID Results (Privacy-shielded opt-in) */}
      <MotherConfidentialSerologyDisclosure
        mode="child"
        targetId={child.id}
        onNotice={(msg) => setStatusNotice(msg)}
      />
    </div>
  );
}
