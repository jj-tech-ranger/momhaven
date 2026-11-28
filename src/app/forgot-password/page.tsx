"use client";

import { AlertCircle, ArrowLeft, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface PasswordResetRequestResponse {
  data?: {
    message?: string;
  } | null;
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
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
      const response = await fetch("/api/auth/password-reset/request", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ email }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as PasswordResetRequestResponse | null;

      if (response.ok) {
        setSubmittedMessage(
          payload?.data?.message ?? en.forgotPassword.sentFallback,
        );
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
          <h1 className="font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.forgotPassword.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.forgotPassword.subtitle}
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

            {submittedMessage ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] p-4">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--accent-sage)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--status-success-ink)]">
                    {en.forgotPassword.sentTitle}
                  </p>
                  <p className="mt-1 text-sm text-[var(--status-success-ink)]">
                    {submittedMessage}
                  </p>
                </div>
              </div>
            ) : null}
          </div>

          {!submittedMessage ? (
            <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="forgot-email"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.forgotPassword.emailLabel}
                </label>
                <input
                  id="forgot-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={en.forgotPassword.emailPlaceholder}
                  aria-invalid={Boolean(fieldErrors.email?.length)}
                  aria-describedby={
                    fieldErrors.email?.length ? "forgot-email-error" : undefined
                  }
                  className="mh-input mt-2"
                />
                {fieldErrors.email?.length ? (
                  <p
                    id="forgot-email-error"
                    className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                  >
                    <AlertCircle
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{fieldErrors.email[0]}</span>
                  </p>
                ) : null}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="mh-btn-primary mt-2 w-full text-base"
              >
                {isSubmitting
                  ? en.forgotPassword.submittingButton
                  : en.forgotPassword.submitButton}
              </button>
            </form>
          ) : null}

          <p className="mt-6 border-t border-purple-950/10 pt-5 text-center text-sm text-[var(--text-muted)]">
            <Link
              href="/login"
              className="font-semibold text-[var(--brand-purple)] underline underline-offset-4 hover:text-[var(--brand-plum)]"
            >
              {en.forgotPassword.backToLogin}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
