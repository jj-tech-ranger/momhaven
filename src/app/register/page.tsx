"use client";

import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { BrandMark } from "@/components/BrandMark";
import { en } from "@/lib/i18n";

interface RegisterErrorResponse {
  data: null;
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export default function RegisterPage() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [inviteCode, setInviteCode] = useState("");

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
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          fullName,
          dateOfBirth,
          email,
          phone: phone.trim().length > 0 ? phone : null,
          password,
          inviteCode,
        }),
      });

      if (response.ok) {
        router.push("/verify-email?sent=1");
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as RegisterErrorResponse | null;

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
            {en.register.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.register.subtitle}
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
                htmlFor="register-full-name"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.fullNameLabel}
              </label>
              <input
                id="register-full-name"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder={en.register.fullNamePlaceholder}
                aria-invalid={Boolean(fieldErrors.fullName?.length)}
                aria-describedby={
                  fieldErrors.fullName?.length
                    ? "register-full-name-error"
                    : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.fullName?.length ? (
                <p
                  id="register-full-name-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.fullName[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-dob"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.dateOfBirthLabel}
              </label>
              <input
                id="register-dob"
                name="dateOfBirth"
                type="date"
                autoComplete="bday"
                required
                value={dateOfBirth}
                onChange={(event) => setDateOfBirth(event.target.value)}
                aria-invalid={Boolean(fieldErrors.dateOfBirth?.length)}
                aria-describedby={
                  fieldErrors.dateOfBirth?.length
                    ? "register-dob-error"
                    : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.dateOfBirth?.length ? (
                <p
                  id="register-dob-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.dateOfBirth[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-email"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.emailLabel}
              </label>
              <input
                id="register-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={en.register.emailPlaceholder}
                aria-invalid={Boolean(fieldErrors.email?.length)}
                aria-describedby={
                  fieldErrors.email?.length ? "register-email-error" : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.email?.length ? (
                <p
                  id="register-email-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.email[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-phone"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.phoneLabel}
              </label>
              <input
                id="register-phone"
                name="phone"
                type="tel"
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder={en.register.phonePlaceholder}
                aria-invalid={Boolean(fieldErrors.phone?.length)}
                aria-describedby={
                  fieldErrors.phone?.length ? "register-phone-error" : undefined
                }
                className="mh-input mt-2"
              />
              {fieldErrors.phone?.length ? (
                <p
                  id="register-phone-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.phone[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-password"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.passwordLabel}
              </label>
              <input
                id="register-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldErrors.password?.length)}
                aria-describedby={
                  fieldErrors.password?.length
                    ? "register-password-hint register-password-error"
                    : "register-password-hint"
                }
                className="mh-input mt-2"
              />
              <p
                id="register-password-hint"
                className="mt-1.5 text-xs text-[var(--text-muted)]"
              >
                {en.register.passwordHint}
              </p>
              {fieldErrors.password?.length ? (
                <p
                  id="register-password-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.password[0]}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="register-invite-code"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.register.inviteCodeLabel}
              </label>
              <input
                id="register-invite-code"
                name="inviteCode"
                type="text"
                autoComplete="off"
                value={inviteCode}
                onChange={(event) => setInviteCode(event.target.value)}
                placeholder={en.register.inviteCodePlaceholder}
                aria-invalid={Boolean(fieldErrors.inviteCode?.length)}
                aria-describedby={
                  fieldErrors.inviteCode?.length
                    ? "register-invite-hint register-invite-error"
                    : "register-invite-hint"
                }
                className="mh-input mt-2"
              />
              <p
                id="register-invite-hint"
                className="mt-1.5 text-xs text-[var(--text-muted)]"
              >
                {en.register.inviteCodeHint}
              </p>
              {fieldErrors.inviteCode?.length ? (
                <p
                  id="register-invite-error"
                  className="mt-1.5 flex items-center gap-1.5 text-sm font-medium text-[var(--status-error-ink)]"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.inviteCode[0]}</span>
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="mh-btn-primary mt-2 w-full text-base"
            >
              {isSubmitting
                ? en.register.submittingButton
                : en.register.submitButton}
            </button>
          </form>

          <div className="mt-6 space-y-2 border-t border-purple-950/10 pt-5 text-center text-sm text-[var(--text-muted)]">
            <p>
              {en.register.alreadyHaveAccount}{" "}
              <Link
                href="/login"
                className="font-semibold text-[var(--brand-purple)] underline underline-offset-4 hover:text-[var(--brand-plum)]"
              >
                {en.register.signInLink}
              </Link>
            </p>
            <p>
              {en.register.needVerificationPrompt}{" "}
              <Link
                href="/verify-email"
                className="font-semibold text-[var(--brand-purple)] underline underline-offset-4 hover:text-[var(--brand-plum)]"
              >
                {en.register.resendVerificationLink}
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
