"use client";

import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { MotherShell } from "@/components/MotherShell";
import { en } from "@/lib/i18n";

interface CreatePregnancyResponse {
  data?: {
    pregnancy?: {
      id?: string;
    };
  } | null;
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export default function NewPregnancyPage() {
  const router = useRouter();

  const [lmpDate, setLmpDate] = useState("");
  const [eddDate, setEddDate] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/pregnancies", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          lmpDate: lmpDate.trim().length > 0 ? lmpDate.trim() : null,
          eddDate: eddDate.trim().length > 0 ? eddDate.trim() : null,
        }),
      });

      if (response.status === 401) {
        router.push("/login");
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as CreatePregnancyResponse | null;

      if (response.ok && payload?.data?.pregnancy?.id) {
        router.push(`/pregnancies/${payload.data.pregnancy.id}`);
        router.refresh();
        return;
      }

      setFormError(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setFormError(en.common.networkError);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <MotherShell activeTab="journey">
      <div className="space-y-5">
        <Link
          href="/journey"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.pregnancy.new.backToJourney}</span>
        </Link>

        <section className="mh-card p-6 sm:p-7">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {en.pregnancy.new.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.pregnancy.new.subtitle}
          </p>

          <div aria-live="polite" className="mt-4">
            {formError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{formError}</span>
              </div>
            ) : null}
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="new-pregnancy-lmp"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.new.lmpLabel}
              </label>
              <input
                id="new-pregnancy-lmp"
                name="lmpDate"
                type="date"
                value={lmpDate}
                onChange={(event) => setLmpDate(event.target.value)}
                aria-invalid={Boolean(fieldErrors.lmpDate?.length)}
                aria-describedby={
                  fieldErrors.lmpDate?.length
                    ? "new-pregnancy-lmp-hint new-pregnancy-lmp-error"
                    : "new-pregnancy-lmp-hint"
                }
                className="mh-input mt-2"
              />
              <p
                id="new-pregnancy-lmp-hint"
                className="mt-1.5 text-xs text-[var(--text-muted)]"
              >
                {en.pregnancy.new.lmpHint}
              </p>
              {fieldErrors.lmpDate?.length ? (
                <p
                  id="new-pregnancy-lmp-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.lmpDate[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="new-pregnancy-edd"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.pregnancy.new.eddLabel}
              </label>
              <input
                id="new-pregnancy-edd"
                name="eddDate"
                type="date"
                value={eddDate}
                onChange={(event) => setEddDate(event.target.value)}
                aria-invalid={Boolean(fieldErrors.eddDate?.length)}
                aria-describedby={
                  fieldErrors.eddDate?.length
                    ? "new-pregnancy-edd-hint new-pregnancy-edd-error"
                    : "new-pregnancy-edd-hint"
                }
                className="mh-input mt-2"
              />
              <p
                id="new-pregnancy-edd-hint"
                className="mt-1.5 text-xs text-[var(--text-muted)]"
              >
                {en.pregnancy.new.eddHint}
              </p>
              {fieldErrors.eddDate?.length ? (
                <p
                  id="new-pregnancy-edd-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.eddDate[0]}</span>
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 pt-1">
              <button
                type="submit"
                disabled={isSubmitting}
                className="mh-btn-primary w-full text-base"
              >
                {isSubmitting
                  ? en.pregnancy.new.submittingButton
                  : en.pregnancy.new.submitButton}
              </button>
              <Link href="/journey" className="mh-btn-secondary w-full text-sm">
                {en.pregnancy.new.cancelButton}
              </Link>
            </div>
          </form>
        </section>
      </div>
    </MotherShell>
  );
}
