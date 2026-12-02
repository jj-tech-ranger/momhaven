"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, MailCheck } from "lucide-react";
import Link from "next/link";
import { type FormEvent, use, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface VerifyEmailPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

interface ApiErrorPayload {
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

type VerifyStatus = "confirm" | "verifying" | "verified" | "error" | "sent";

function ResendVerificationForm() {
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setFieldError(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/auth/resend-verification", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (response.ok) {
        const payload = (await response.json().catch(() => null)) as {
          data?: { message?: string };
        } | null;
        setSuccessMessage(
          payload?.data?.message ?? en.verifyEmail.resendSuccessNotice,
        );
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      const emailErr = payload?.error?.fieldErrors?.email?.[0] ?? null;
      if (emailErr) {
        setFieldError(emailErr);
      } else {
        setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
      }
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-6 border-t border-purple-950/10 pt-5 text-left">
      <h2 className="text-sm font-bold text-[var(--brand-plum)]">
        {en.verifyEmail.resendHeading}
      </h2>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
        {en.verifyEmail.resendSubtitle}
      </p>

      <div aria-live="polite" className="mt-3 space-y-2">
        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-error-ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}

        {successMessage ? (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{successMessage}</span>
          </div>
        ) : null}
      </div>

      <form onSubmit={handleResend} noValidate className="mt-3 space-y-3">
        <div>
          <label
            htmlFor="resend-verify-email"
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {en.verifyEmail.resendEmailLabel}
          </label>
          <input
            id="resend-verify-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder={en.verifyEmail.resendEmailPlaceholder}
            aria-invalid={Boolean(fieldError)}
            aria-describedby={
              fieldError ? "resend-verify-email-error" : undefined
            }
            className="mh-input mt-1.5"
          />
          {fieldError ? (
            <p
              id="resend-verify-email-error"
              className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]"
            >
              {fieldError}
            </p>
          ) : null}
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="mh-btn-secondary w-full text-sm"
        >
          {submitting
            ? en.verifyEmail.resendingButton
            : en.verifyEmail.resendButton}
        </button>
      </form>
    </div>
  );
}

export default function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const resolvedParams = use(searchParams);
  const initialToken = getSingleParam(resolvedParams.token);

  const [pendingToken, setPendingToken] = useState<string | null>(
    initialToken ?? null,
  );
  const [status, setStatus] = useState<VerifyStatus>(
    initialToken ? "confirm" : "sent",
  );
  const [errorMessage, setErrorMessage] = useState<string>(
    en.verifyEmail.errorFallback,
  );

  async function handleConfirmVerification() {
    if (!pendingToken || status === "verifying") {
      return;
    }

    const tokenToVerify = pendingToken;
    setPendingToken(null);
    setStatus("verifying");

    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", "/verify-email");
    }

    try {
      const response = await fetch("/api/auth/verify-email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ token: tokenToVerify }),
      });

      if (response.ok) {
        setStatus("verified");
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      setErrorMessage(
        payload?.error?.message ?? en.verifyEmail.errorFallback,
      );
      setStatus("error");
    } catch {
      setErrorMessage(en.common.networkError);
      setStatus("error");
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

        <section aria-live="polite" className="mh-card p-6 sm:p-8">
          {status === "confirm" ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.verifyEmail.confirmTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.verifyEmail.confirmBody}
              </p>
              <button
                type="button"
                onClick={() => void handleConfirmVerification()}
                className="mh-btn-primary mt-6 w-full text-base"
              >
                {en.verifyEmail.confirmButton}
              </button>
            </div>
          ) : null}

          {status === "verifying" ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.verifyEmail.verifyingTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.verifyEmail.verifyingBody}
              </p>
            </div>
          ) : null}

          {status === "verified" ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--status-success-bg)] text-[var(--accent-sage)]">
                <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.verifyEmail.successTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.verifyEmail.successBody}
              </p>
              <Link
                href="/login"
                className="mh-btn-primary mt-6 w-full text-base"
              >
                {en.verifyEmail.signInCta}
              </Link>
            </div>
          ) : null}

          {status === "error" ? (
            <div>
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.verifyEmail.errorTitle}
              </h1>
              <ResendVerificationForm />
              <div className="mt-5 flex flex-col gap-3">
                <Link href="/login" className="mh-btn-primary w-full text-base">
                  {en.verifyEmail.signInCta}
                </Link>
                <Link
                  href="/register"
                  className="mh-btn-secondary w-full text-sm"
                >
                  {en.verifyEmail.registerAgainCta}
                </Link>
              </div>
            </div>
          ) : null}

          {status === "sent" ? (
            <div className="text-center">
              <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-plum)]">
                <MailCheck className="h-6 w-6" aria-hidden="true" />
              </div>
              <h1 className="mt-4 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
                {en.verifyEmail.sentTitle}
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-muted)]">
                {en.verifyEmail.sentBody}
              </p>
              <Link
                href="/login"
                className="mh-btn-primary mt-6 w-full text-base"
              >
                {en.verifyEmail.signInCta}
              </Link>
              <ResendVerificationForm />
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
