"use client";

import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface ClinicLoginResponseBody {
  data?: {
    user?: {
      role?: string;
    };
  } | null;
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export default function ClinicLoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as ClinicLoginResponseBody | null;

      if (response.ok) {
        const role = payload?.data?.user?.role;
        router.push(role === "MOTHER" ? "/home" : "/clinic");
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
    <div className="flex flex-1 flex-col bg-[var(--bg-ivory)]">
      <header className="mx-auto flex w-full max-w-md items-center justify-between px-4 pt-5">
        <BrandMark variant="compact" href="/" />
        <Link
          href="/"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.common.backToHome}</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-12 pt-6">
        <section className="mh-card p-6 sm:p-8">
          <p className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold tracking-wide text-[var(--brand-plum)]">
            {en.clinicLogin.eyebrow}
          </p>

          <h1 className="mt-3 font-serif text-2xl font-semibold tracking-tight text-[var(--brand-plum)]">
            {en.clinicLogin.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.clinicLogin.subtitle}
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

          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
            <div>
              <label
                htmlFor="clinic-login-email"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.clinicLogin.emailLabel}
              </label>
              <input
                id="clinic-login-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={en.clinicLogin.emailPlaceholder}
                aria-invalid={Boolean(fieldErrors.email?.length)}
                aria-describedby={
                  fieldErrors.email?.length
                    ? "clinic-login-email-error"
                    : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.email?.length ? (
                <p
                  id="clinic-login-email-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.email[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="clinic-login-password"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.clinicLogin.passwordLabel}
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-semibold text-[var(--brand-purple)] underline underline-offset-4 hover:text-[var(--brand-plum)]"
                >
                  {en.clinicLogin.forgotPasswordLink}
                </Link>
              </div>
              <input
                id="clinic-login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldErrors.password?.length)}
                aria-describedby={
                  fieldErrors.password?.length
                    ? "clinic-login-password-error"
                    : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.password?.length ? (
                <p
                  id="clinic-login-password-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.password[0]}</span>
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mh-btn-primary mt-2 w-full text-base"
            >
              {isSubmitting
                ? en.clinicLogin.submittingButton
                : en.clinicLogin.submitButton}
            </button>
          </form>

          <p className="mt-5 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3 text-xs font-medium leading-relaxed text-[var(--brand-plum)]">
            {en.clinicLogin.provisionNotice}
          </p>

          <p className="mt-5 border-t border-purple-950/10 pt-5 text-center text-sm text-[var(--text-muted)]">
            {en.clinicLogin.motherPrompt}{" "}
            <Link
              href="/login"
              className="font-semibold text-[var(--brand-purple)] underline underline-offset-4 hover:text-[var(--brand-plum)]"
            >
              {en.clinicLogin.motherLink}
            </Link>
          </p>
        </section>
      </main>
    </div>
  );
}
