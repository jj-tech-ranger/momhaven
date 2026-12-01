"use client";

import { AlertCircle, CheckCircle2, PencilLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { RecordOrigin } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

export interface SerializedObstetricSummary {
  entryId: string;
  gravida: number | null;
  parity: number | null;
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
}

interface MotherObstetricFormProps {
  current: SerializedObstetricSummary | null;
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function MotherObstetricForm({ current }: MotherObstetricFormProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [gravida, setGravida] = useState(
    current?.gravida !== null && current?.gravida !== undefined
      ? String(current.gravida)
      : "",
  );
  const [parity, setParity] = useState(
    current?.parity !== null && current?.parity !== undefined
      ? String(current.parity)
      : "",
  );
  const [correctionReason, setCorrectionReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const hasExisting = current !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setErrorMessage(null);
    setFieldErrors({});
    setSavedNotice(null);

    try {
      const parsedGravida = Number(gravida.trim());
      const parsedParity = Number(parity.trim());

      const response = await fetch("/api/mother/obstetric", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          gravida:
            gravida.trim().length > 0 && Number.isFinite(parsedGravida)
              ? parsedGravida
              : -1,
          parity:
            parity.trim().length > 0 && Number.isFinite(parsedParity)
              ? parsedParity
              : -1,
          ...(hasExisting ? { correctionReason: correctionReason.trim() } : {}),
        }),
      });

      if (response.ok) {
        setOpen(false);
        setCorrectionReason("");
        setSavedNotice(en.obstetric.savedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-5 border-t border-[#230A49]/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[var(--brand-plum)]">
            {en.obstetric.heading}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {en.obstetric.subtitle}
          </p>
        </div>

        {!open ? (
          <button
            type="button"
            onClick={() => {
              setGravida(
                current?.gravida !== null && current?.gravida !== undefined
                  ? String(current.gravida)
                  : "",
              );
              setParity(
                current?.parity !== null && current?.parity !== undefined
                  ? String(current.parity)
                  : "",
              );
              setCorrectionReason("");
              setErrorMessage(null);
              setFieldErrors({});
              setOpen(true);
            }}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
          >
            <PencilLine className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {hasExisting
                ? en.obstetric.updateButton
                : en.obstetric.addButton}
            </span>
          </button>
        ) : null}
      </div>

      <div aria-live="polite" className="mt-2">
        {savedNotice ? (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-xs font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-3.5 w-3.5 shrink-0"
              aria-hidden="true"
            />
            <span>{savedNotice}</span>
          </div>
        ) : null}
      </div>

      {current ? (
        <div className="mt-3 rounded-2xl bg-[var(--surface-lilac)]/60 p-3.5">
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.obstetric.gravidaLabel}
              </dt>
              <dd className="mt-0.5 font-bold text-[var(--brand-plum)]">
                {current.gravida ?? en.obstetric.notRecorded}
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold text-[var(--text-muted)]">
                {en.obstetric.parityLabel}
              </dt>
              <dd className="mt-0.5 font-bold text-[var(--brand-plum)]">
                {current.parity ?? en.obstetric.notRecorded}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-xs font-medium text-[var(--brand-plum)]">
            {current.origin === "CLINIC_RECORDED"
              ? `${en.pregnancy.provenance.sourceClinic}${current.clinicName ? ` · ${current.clinicName}` : ""}`
              : en.pregnancy.provenance.sourceMother}{" "}
            · {en.pregnancy.provenance.authorPrefix}: {current.authorName}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          {en.obstetric.emptyText}
        </p>
      )}

      {open ? (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="mt-4 space-y-3.5 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-4"
        >
          <div aria-live="polite">
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3 py-2 text-xs font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="obstetric-gravida"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.obstetric.gravidaLabel}
              </label>
              <input
                id="obstetric-gravida"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                step={1}
                required
                value={gravida}
                onChange={(e) => setGravida(e.target.value)}
                aria-invalid={Boolean(fieldErrors.gravida?.length)}
                className="mh-input mt-1"
              />
              {fieldErrors.gravida?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {fieldErrors.gravida[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="obstetric-parity"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.obstetric.parityLabel}
              </label>
              <input
                id="obstetric-parity"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                step={1}
                required
                value={parity}
                onChange={(e) => setParity(e.target.value)}
                aria-invalid={Boolean(fieldErrors.parity?.length)}
                className="mh-input mt-1"
              />
              {fieldErrors.parity?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {fieldErrors.parity[0]}
                </p>
              ) : null}
            </div>
          </div>

          {hasExisting ? (
            <div>
              <label
                htmlFor="obstetric-reason"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.obstetric.reasonLabel}
              </label>
              <input
                id="obstetric-reason"
                type="text"
                required
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                placeholder={en.obstetric.reasonPlaceholder}
                aria-invalid={Boolean(fieldErrors.correctionReason?.length)}
                className="mh-input mt-1"
              />
              {fieldErrors.correctionReason?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {fieldErrors.correctionReason[0]}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary text-xs"
            >
              {saving ? en.obstetric.savingButton : en.obstetric.saveButton}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => setOpen(false)}
              className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
            >
              {en.obstetric.cancelButton}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
