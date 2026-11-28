"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, MailCheck } from "lucide-react";
import Link from "next/link";
import { use, useEffect, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface VerifyEmailPageProps {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

interface VerifyOutcome {
  ok: boolean;
  message?: string;
}

const verificationRequests = new Map<string, Promise<VerifyOutcome>>();

function verifyTokenOnce(token: string): Promise<VerifyOutcome> {
  const existing = verificationRequests.get(token);
  if (existing) {
    return existing;
  }

  const requestPromise = fetch("/api/auth/verify-email", {
    method: "POST",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify({ token }),
  })
    .then(async (response): Promise<VerifyOutcome> => {
      if (response.ok) {
        return { ok: true };
      }
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      return {
        ok: false,
        message: payload?.error?.message ?? en.verifyEmail.errorFallback,
      };
    })
    .catch((): VerifyOutcome => ({
      ok: false,
      message: en.common.networkError,
    }));

  verificationRequests.set(token, requestPromise);
  return requestPromise;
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

type VerifyStatus = "sent" | "verifying" | "verified" | "error";

export default function VerifyEmailPage({
  searchParams,
}: VerifyEmailPageProps) {
  const resolvedParams = use(searchParams);
  const token = getSingleParam(resolvedParams.token);

  const [status, setStatus] = useState<VerifyStatus>(
    token ? "verifying" : "sent",
  );
  const [errorMessage, setErrorMessage] = useState<string>(
    en.verifyEmail.errorFallback,
  );

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;
    void verifyTokenOnce(token).then((outcome) => {
      if (cancelled) {
        return;
      }
      if (outcome.ok) {
        setStatus("verified");
      } else {
        setErrorMessage(outcome.message ?? en.verifyEmail.errorFallback);
        setStatus("error");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [token]);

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
              <div className="mt-6 flex flex-col gap-3">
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
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}
