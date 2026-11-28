"use client";

import { AlertCircle, ArrowLeft, Bell, Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { en } from "@/lib/i18n";

export interface SerializedNotification {
  id: string;
  clinicName: string | null;
  messageText: string;
  isRead: boolean;
  createdDate: string;
}

interface MotherNotificationsClientProps {
  notifications: ReadonlyArray<SerializedNotification>;
}

interface ApiErrorPayload {
  error?: {
    message?: string;
  };
}

export function MotherNotificationsClient({
  notifications,
}: MotherNotificationsClientProps) {
  const router = useRouter();
  const [markingId, setMarkingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleMarkRead(notificationId: string) {
    if (markingId) {
      return;
    }

    setMarkingId(notificationId);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ notificationId }),
      });

      if (response.ok) {
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setMarkingId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/profile"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.notifications.backToProfile}</span>
      </Link>

      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.notifications.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.notifications.subtitle}
        </p>
      </section>

      <div aria-live="polite">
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

      {notifications.length === 0 ? (
        <section className="mh-card p-6 text-center">
          <div className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
            <Bell className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-base font-bold text-[var(--brand-plum)]">
            {en.notifications.emptyTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            {en.notifications.emptyBody}
          </p>
        </section>
      ) : (
        <div className="space-y-3">
          {notifications.map((item) => (
            <article
              key={item.id}
              className={`rounded-2xl border p-5 ${
                item.isRead
                  ? "border-[#230A49]/10 bg-white"
                  : "border-[#5B21B6]/20 bg-[var(--surface-lilac)]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--brand-plum)]">
                  {item.createdDate}
                </span>
                {item.isRead ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-muted)]">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{en.notifications.readLabel}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                    {en.notifications.unreadBadge}
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-sm font-medium leading-relaxed text-[var(--text-charcoal)]">
                {item.messageText}
              </p>

              {!item.isRead ? (
                <div className="mt-3.5">
                  <button
                    type="button"
                    disabled={markingId !== null}
                    onClick={() => handleMarkRead(item.id)}
                    className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] shadow-xs transition-colors hover:bg-[var(--surface-lavender)] disabled:opacity-60"
                  >
                    {markingId === item.id
                      ? en.notifications.markingReadButton
                      : en.notifications.markReadButton}
                  </button>
                </div>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
