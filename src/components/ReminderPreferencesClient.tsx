"use client";

import { AlertCircle, ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { en } from "@/lib/i18n";

interface ReminderPreferencesClientProps {
  initialPreferences: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
    optedOut: boolean;
    quietStartTime: string;
    quietEndTime: string;
  };
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function ReminderPreferencesClient({
  initialPreferences,
}: ReminderPreferencesClientProps) {
  const router = useRouter();
  const [inAppEnabled, setInAppEnabled] = useState(
    initialPreferences.inAppEnabled,
  );
  const [emailEnabled, setEmailEnabled] = useState(
    initialPreferences.emailEnabled,
  );
  const [optedOut, setOptedOut] = useState(initialPreferences.optedOut);
  const [quietStartTime, setQuietStartTime] = useState(
    initialPreferences.quietStartTime,
  );
  const [quietEndTime, setQuietEndTime] = useState(
    initialPreferences.quietEndTime,
  );
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;

    setSaving(true);
    setSavedNotice(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/reminder-preferences", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          inAppEnabled,
          emailEnabled,
          optedOut,
          quietStartTime: quietStartTime.trim(),
          quietEndTime: quietEndTime.trim(),
        }),
      });

      if (response.ok) {
        setSavedNotice(en.reminderPrefs.savedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/reminders"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.reminderPrefs.backToReminders}</span>
      </Link>

      <section className="mh-card p-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
          {en.reminderPrefs.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.reminderPrefs.subtitle}
        </p>

        <div aria-live="polite" className="mt-4 space-y-2">
          {savedNotice ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-ink)]">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{savedNotice}</span>
            </div>
          ) : null}

          {errorMessage ? (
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
          ) : null}
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-5">
          <div className="space-y-3">
            <label
              htmlFor="pref-inapp"
              className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/50 p-4"
            >
              <input
                id="pref-inapp"
                type="checkbox"
                checked={inAppEnabled}
                onChange={(e) => setInAppEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#5B21B6]"
              />
              <span>
                <span className="block text-sm font-bold text-[var(--brand-plum)]">
                  {en.reminderPrefs.inAppLabel}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--text-muted)]">
                  {en.reminderPrefs.inAppHint}
                </span>
              </span>
            </label>

            <label
              htmlFor="pref-email"
              className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/50 p-4"
            >
              <input
                id="pref-email"
                type="checkbox"
                checked={emailEnabled}
                onChange={(e) => setEmailEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#5B21B6]"
              />
              <span>
                <span className="block text-sm font-bold text-[var(--brand-plum)]">
                  {en.reminderPrefs.emailLabel}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--text-muted)]">
                  {en.reminderPrefs.emailHint}
                </span>
              </span>
            </label>

            <label
              htmlFor="pref-optout"
              className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#230A49]/15 bg-white p-4"
            >
              <input
                id="pref-optout"
                type="checkbox"
                checked={optedOut}
                onChange={(e) => setOptedOut(e.target.checked)}
                className="mt-1 h-4 w-4 accent-[#5B21B6]"
              />
              <span>
                <span className="block text-sm font-bold text-[var(--brand-plum)]">
                  {en.reminderPrefs.optOutLabel}
                </span>
                <span className="mt-0.5 block text-xs leading-relaxed text-[var(--text-muted)]">
                  {en.reminderPrefs.optOutHint}
                </span>
              </span>
            </label>
          </div>

          <fieldset className="space-y-3 rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/40 p-4">
            <legend className="text-sm font-bold text-[var(--brand-plum)]">
              {en.reminderPrefs.quietHoursHeading}
            </legend>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {en.reminderPrefs.quietHoursHint}
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="pref-quiet-start"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminderPrefs.quietStartLabel}
                </label>
                <input
                  id="pref-quiet-start"
                  type="time"
                  required
                  value={quietStartTime}
                  onChange={(e) => setQuietStartTime(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="pref-quiet-end"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminderPrefs.quietEndLabel}
                </label>
                <input
                  id="pref-quiet-end"
                  type="time"
                  required
                  value={quietEndTime}
                  onChange={(e) => setQuietEndTime(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
          </fieldset>

          <div className="space-y-2 rounded-2xl bg-[var(--surface-lilac)] p-4 text-xs leading-relaxed text-[var(--brand-plum)]">
            <p className="flex items-start gap-2 font-semibold">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{en.reminderPrefs.privacyNote}</span>
            </p>
            <p className="text-[var(--text-muted)]">
              {en.reminderPrefs.securityNote}
            </p>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="mh-btn-primary w-full text-sm"
          >
            {saving ? en.reminderPrefs.savingButton : en.reminderPrefs.saveButton}
          </button>
        </form>
      </section>
    </div>
  );
}
