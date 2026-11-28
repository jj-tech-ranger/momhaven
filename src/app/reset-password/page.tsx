"use client";

import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { type FormEvent, use, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface ResetPasswordPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

interface ResetConfirmResponse {
  data?: {
    reset?: boolean;
  } | null;
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

function getSingleParam(
  value: string | string[] | undefined,
): string | undefined {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (Array.isArray(value) && value.length > 0) {
    const trimmed = value[0]?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  }
  return undefined;
}

export default function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const resolvedParams = use(searchParams);
  const token = getSingleParam(resolvedParams.token);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isComplete, setIsComplete] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!token || isSubmitting) {
      return;
    }

    setFormError(null);
    setFieldErrors({});

    if (newPassword !== confirmPassword) {
      setFieldErrors({
        confirmPassword: [en.resetPassword.passwordMismatch],
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          token,
          newPassword,
        }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as ResetConfirmResponse | null;

      if (response.ok) {
        setIsComplete(true);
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
    <div className="mh-hero-glow flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-md items-center px-4 pt-5">
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.common.backToHome}</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-12 pt-4">
        <div className="mb-6 flex justify-center">
          <BrandMark variant="full" size="auth" />
        </div>

        <section className="mh-card p-6 sm:p-8">
          {!token ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-error-bg)] text-[var(--status-error-ink)]">
                <AlertCircle className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.resetPassword.missingTokenTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.resetPassword.missingTokenBody}
              </p>
              <Link
                href="/forgot-password"
                className="mh-btn-primary mt-6 w-full text-base"
              >
                {en.resetPassword.requestNewLink}
              </Link>
            </div>
          ) : isComplete ? (
            <div aria-live="polite" className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-success-bg)] text-[var(--accent-sage)]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.resetPassword.successTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.resetPassword.successBody}
              </p>
              <Link
                href="/login"
                className="mh-btn-primary mt-6 w-full text-base"
              >
                {en.resetPassword.signInCta}
              </Link>
            </div>
          ) : (
            <>
              <h1 className="font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
                {en.resetPassword.title}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.resetPassword.subtitle}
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

              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-6 space-y-5"
              >
                <div>
                  <label
                    htmlFor="reset-new-password"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.resetPassword.newPasswordLabel}
                  </label>
                  <input
                    id="reset-new-password"
                    name="newPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.newPassword?.length)}
                    aria-describedby={
                      fieldErrors.newPassword?.length
                        ? "reset-password-hint reset-password-error"
                        : "reset-password-hint"
                    }
                    className="mh-input mt-2"
                  />
                  <p
                    id="reset-password-hint"
                    className="mt-1.5 text-xs text-[var(--text-muted)]"
                  >
                    {en.resetPassword.newPasswordHint}
                  </p>
                  {fieldErrors.newPassword?.length ? (
                    <p
                      id="reset-password-error"
                      className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                    >
                      <AlertCircle
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{fieldErrors.newPassword[0]}</span>
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.resetPassword.confirmPasswordLabel}
                  </label>
                  <input
                    id="reset-confirm-password"
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.confirmPassword?.length)}
                    aria-describedby={
                      fieldErrors.confirmPassword?.length
                        ? "reset-confirm-error"
                        : undefined
                    }
                    className="mh-input mt-2"
                  />
                  {fieldErrors.confirmPassword?.length ? (
                    <p
                      id="reset-confirm-error"
                      className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                    >
                      <AlertCircle
                        className="h-4 w-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>{fieldErrors.confirmPassword[0]}</span>
                    </p>
                  ) : null}
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="mh-btn-primary mt-2 w-full text-base"
                >
                  {isSubmitting
                    ? en.resetPassword.submittingButton
                    : en.resetPassword.submitButton}
                </button>
              </form>
            </>
          )}
        </section>
      </main>
    </div>
  );
}
