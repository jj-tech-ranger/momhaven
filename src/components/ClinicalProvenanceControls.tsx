"use client";

import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  PencilLine,
  ShieldCheck,
  User,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import type { RecordOrigin } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { VerificationStatus } from "@/lib/pregnancy";

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function ProvenancePills({
  origin,
  authorName,
  clinicName,
  verificationStatus,
}: {
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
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
      ? en.pregnancy.provenance.verificationVerified
      : verificationStatus === "UNVERIFIED"
        ? en.pregnancy.provenance.verificationUnverified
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

export function ClinicCorrectionRequestControl({
  entryId,
  onSubmitted,
  inputIdPrefix = "req-corr",
}: {
  entryId: string;
  onSubmitted: (message: string) => void;
  inputIdPrefix?: string;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/correction-requests", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetEntryId: entryId,
          note: note.trim(),
        }),
      });
      if (response.ok) {
        setOpen(false);
        setNote("");
        setSent(true);
        onSubmitted(en.motherCorrections.submittedNotice);
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setError(en.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  if (sent && !open) {
    return (
      <p className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--status-success-ink)]">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{en.motherCorrections.submittedNotice}</span>
      </p>
    );
  }

  const inputId = `${inputIdPrefix}-${entryId}`;

  return (
    <div className="mt-3">
      {!open ? (
        <button
          type="button"
          onClick={() => {
            setError(null);
            setOpen(true);
          }}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
        >
          <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{en.motherCorrections.requestButton}</span>
        </button>
      ) : (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5"
        >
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
          <div>
            <label
              htmlFor={inputId}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {en.motherCorrections.noteLabel}
            </label>
            <textarea
              id={inputId}
              rows={2}
              required
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder={en.motherCorrections.notePlaceholder}
              className="mh-input mt-1 min-h-20 py-2"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="mh-btn-primary text-xs"
            >
              {submitting
                ? en.motherCorrections.submittingButton
                : en.motherCorrections.submitButton}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              {en.motherCorrections.cancelButton}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
