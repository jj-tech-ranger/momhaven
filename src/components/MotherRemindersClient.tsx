"use client";

import {
  AlertCircle,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  SlidersHorizontal,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { ReminderPlanState } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { ReminderDisplayGroup } from "@/lib/reminders";

export interface ReminderTargetOption {
  key: string;
  targetType: "PREGNANCY" | "CHILD" | "BIRTH_EVENT" | "MOTHER";
  targetId: string;
  label: string;
}

export interface SerializedMotherReminder {
  id: string;
  title: string;
  visitDateIso: string;
  visitTimeHHMM: string;
  state: ReminderPlanState;
  displayGroup: ReminderDisplayGroup;
  targetLabel: string;
  creatingClinicName: string | null;
  motherCompletedAt: string | null;
  clinicAttendance: {
    clinicName: string;
    attendedDateIso: string;
  } | null;
}

interface MotherRemindersClientProps {
  reminders: ReadonlyArray<SerializedMotherReminder>;
  targetOptions: ReadonlyArray<ReminderTargetOption>;
}

interface CreateReminderApiResponse {
  data?: {
    isPastDate?: boolean;
    pastDateNotice?: string | null;
  };
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function MotherRemindersClient({
  reminders,
  targetOptions,
}: MotherRemindersClientProps) {
  const router = useRouter();
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [pastDateNotice, setPastDateNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add reminder form
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedTargetKey, setSelectedTargetKey] = useState(
    targetOptions[0]?.key ?? "",
  );
  const [title, setTitle] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("09:00");
  const [creating, setCreating] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Inline card action states
  const [confirmDoneId, setConfirmDoneId] = useState<string | null>(null);
  const [markingDoneId, setMarkingDoneId] = useState<string | null>(null);

  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleTitle, setRescheduleTitle] = useState("");
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("09:00");
  const [rescheduling, setRescheduling] = useState(false);

  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const [showRescheduledHistory, setShowRescheduledHistory] = useState(false);

  async function handleCreateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;

    const chosenTarget =
      targetOptions.find((opt) => opt.key === selectedTargetKey) ??
      targetOptions[0];
    if (!chosenTarget) return;

    setCreating(true);
    setActionError(null);
    setStatusNotice(null);
    setPastDateNotice(null);
    setFieldErrors({});

    try {
      const timePart = visitTime.trim().length > 0 ? visitTime.trim() : "09:00";
      const isoDateTime =
        visitDate.trim().length > 0
          ? `${visitDate.trim()}T${timePart}:00+03:00`
          : "";

      const response = await fetch("/api/reminders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: chosenTarget.targetType,
          targetId: chosenTarget.targetId,
          title: title.trim(),
          visitScheduledFor: isoDateTime,
        }),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as CreateReminderApiResponse | null;

      if (response.ok) {
        setShowAddForm(false);
        setTitle("");
        setVisitDate("");
        setVisitTime("09:00");
        if (payload?.data?.isPastDate && payload.data.pastDateNotice) {
          setPastDateNotice(payload.data.pastDateNotice);
        } else {
          setStatusNotice(en.reminders.savedNotice);
        }
        router.refresh();
        return;
      }

      setActionError(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setCreating(false);
    }
  }

  async function handleMarkDone(planId: string) {
    if (markingDoneId) return;
    setMarkingDoneId(planId);
    setActionError(null);
    setStatusNotice(null);
    setPastDateNotice(null);

    try {
      const response = await fetch(`/api/reminders/${planId}/complete`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      if (response.ok) {
        setConfirmDoneId(null);
        setStatusNotice(en.reminders.completedNotice);
        router.refresh();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setMarkingDoneId(null);
    }
  }

  async function handleRescheduleSubmit(
    event: FormEvent<HTMLFormElement>,
    planId: string,
  ) {
    event.preventDefault();
    if (rescheduling) return;
    setRescheduling(true);
    setActionError(null);
    setStatusNotice(null);
    setPastDateNotice(null);

    try {
      const timePart =
        rescheduleTime.trim().length > 0 ? rescheduleTime.trim() : "09:00";
      const isoDateTime =
        rescheduleDate.trim().length > 0
          ? `${rescheduleDate.trim()}T${timePart}:00+03:00`
          : "";

      const response = await fetch(`/api/reminders/${planId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "RESCHEDULE",
          title:
            rescheduleTitle.trim().length > 0
              ? rescheduleTitle.trim()
              : undefined,
          visitScheduledFor: isoDateTime,
        }),
      });

      if (response.ok) {
        setRescheduleId(null);
        setStatusNotice(en.reminders.rescheduledNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setRescheduling(false);
    }
  }

  async function handleCancel(planId: string) {
    if (cancellingId) return;
    setCancellingId(planId);
    setActionError(null);
    setStatusNotice(null);
    setPastDateNotice(null);

    try {
      const response = await fetch(`/api/reminders/${planId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "CANCEL" }),
      });
      if (response.ok) {
        setConfirmCancelId(null);
        setStatusNotice(en.reminders.cancelledNotice);
        router.refresh();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setCancellingId(null);
    }
  }

  const upcoming = reminders.filter((r) => r.displayGroup === "UPCOMING");
  const markedDone = reminders.filter((r) => r.displayGroup === "MARKED_DONE");
  const datePassed = reminders.filter((r) => r.displayGroup === "DATE_PASSED");
  const cancelled = reminders.filter((r) => r.displayGroup === "CANCELLED");
  const rescheduled = reminders.filter((r) => r.displayGroup === "RESCHEDULED");

  function renderReminderCard(item: SerializedMotherReminder) {
    const isPlanned = item.state === "PLANNED";
    const canMarkDone =
      item.state !== "CANCELLED" &&
      item.state !== "SUPERSEDED" &&
      item.motherCompletedAt === null;
    const isConfirmDoneOpen = confirmDoneId === item.id;
    const isRescheduleOpen = rescheduleId === item.id;
    const isConfirmCancelOpen = confirmCancelId === item.id;

    return (
      <article
        key={item.id}
        className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-bold text-[var(--brand-plum)]">
              {item.title}
            </h3>
            <p className="mt-0.5 text-xs font-semibold text-[var(--text-charcoal)]">
              {item.visitDateIso} · {item.visitTimeHHMM} {en.reminders.eatLabel}
            </p>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {item.targetLabel}
            </p>
          </div>
        </div>

        {/* Source pill + separate completion/attendance indicators */}
        <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold ${
              item.creatingClinicName
                ? "bg-[#230A49] text-white"
                : "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
            }`}
          >
            {item.creatingClinicName ? (
              <Building2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            ) : (
              <User className="h-3 w-3 shrink-0" aria-hidden="true" />
            )}
            <span>
              {item.creatingClinicName
                ? `${en.reminders.sourceClinic} · ${item.creatingClinicName}`
                : en.reminders.sourceMother}
            </span>
          </span>

          {item.motherCompletedAt ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2.5 py-1 font-semibold text-[var(--status-success-ink)]">
              <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {en.reminders.markedDoneBadge} ({item.motherCompletedAt})
              </span>
            </span>
          ) : null}

          {item.clinicAttendance ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#230A49]/15 bg-[var(--surface-lilac)] px-2.5 py-1 font-semibold text-[var(--brand-plum)]">
              <CalendarClock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {en.reminders.clinicAttendanceBadge} ·{" "}
                {item.clinicAttendance.clinicName} (
                {item.clinicAttendance.attendedDateIso})
              </span>
            </span>
          ) : null}
        </div>

        {item.displayGroup === "DATE_PASSED" ? (
          <p className="mt-2 text-xs text-[var(--text-muted)]">
            {en.reminders.datePassedNote}
          </p>
        ) : null}

        {/* Actions */}
        {(canMarkDone || isPlanned) &&
        !isConfirmDoneOpen &&
        !isRescheduleOpen &&
        !isConfirmCancelOpen ? (
          <div className="mt-3.5 flex flex-wrap gap-2">
            {canMarkDone ? (
              <button
                type="button"
                onClick={() => {
                  setRescheduleId(null);
                  setConfirmCancelId(null);
                  setConfirmDoneId(item.id);
                }}
                className="inline-flex min-h-9 items-center rounded-full bg-[var(--brand-purple)] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
              >
                {en.reminders.markDoneButton}
              </button>
            ) : null}

            {isPlanned ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDoneId(null);
                    setConfirmCancelId(null);
                    setRescheduleId(item.id);
                    setRescheduleTitle(item.title);
                    setRescheduleDate(item.visitDateIso);
                    setRescheduleTime(item.visitTimeHHMM);
                  }}
                  className="inline-flex min-h-9 items-center rounded-full bg-[var(--surface-lilac)] px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                >
                  {en.reminders.rescheduleButton}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmDoneId(null);
                    setRescheduleId(null);
                    setConfirmCancelId(item.id);
                  }}
                  className="inline-flex min-h-9 items-center rounded-full border border-[#230A49]/20 bg-white px-3.5 py-1 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                >
                  {en.reminders.cancelButton}
                </button>
              </>
            ) : null}
          </div>
        ) : null}

        {/* Mark Done Inline Confirmation */}
        {isConfirmDoneOpen ? (
          <div className="mt-3.5 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5">
            <p className="text-xs font-bold text-[var(--brand-plum)]">
              {en.reminders.markDoneConfirmTitle}
            </p>
            <p className="mt-1 text-xs text-[var(--brand-plum)]">
              {en.reminders.markDoneConfirmNotice}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={markingDoneId === item.id}
                onClick={() => void handleMarkDone(item.id)}
                className="mh-btn-primary text-xs"
              >
                {markingDoneId === item.id
                  ? en.reminders.markingDoneButton
                  : en.reminders.markDoneConfirmButton}
              </button>
              <button
                type="button"
                disabled={markingDoneId === item.id}
                onClick={() => setConfirmDoneId(null)}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                {en.reminders.closeButton}
              </button>
            </div>
          </div>
        ) : null}

        {/* Inline Reschedule Form */}
        {isRescheduleOpen ? (
          <form
            onSubmit={(event) => handleRescheduleSubmit(event, item.id)}
            noValidate
            className="mt-3.5 space-y-3 rounded-2xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-3.5"
          >
            <div>
              <label
                htmlFor={`resched-title-${item.id}`}
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.reminders.titleLabel}
              </label>
              <input
                id={`resched-title-${item.id}`}
                type="text"
                required
                value={rescheduleTitle}
                onChange={(e) => setRescheduleTitle(e.target.value)}
                className="mh-input mt-1"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor={`resched-date-${item.id}`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminders.dateLabel}
                </label>
                <input
                  id={`resched-date-${item.id}`}
                  type="date"
                  required
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor={`resched-time-${item.id}`}
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminders.timeLabel}
                </label>
                <input
                  id={`resched-time-${item.id}`}
                  type="time"
                  required
                  value={rescheduleTime}
                  onChange={(e) => setRescheduleTime(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={rescheduling}
                className="mh-btn-primary text-xs"
              >
                {rescheduling
                  ? en.reminders.reschedulingButton
                  : en.reminders.rescheduleSaveButton}
              </button>
              <button
                type="button"
                disabled={rescheduling}
                onClick={() => setRescheduleId(null)}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                {en.reminders.closeButton}
              </button>
            </div>
          </form>
        ) : null}

        {/* Cancel Two-Step Confirmation */}
        {isConfirmCancelOpen ? (
          <div className="mt-3.5 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)] p-3.5">
            <p className="text-xs font-bold text-[var(--brand-plum)]">
              {en.reminders.cancelConfirmTitle}
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {en.reminders.cancelConfirmBody}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={cancellingId === item.id}
                onClick={() => void handleCancel(item.id)}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--brand-plum)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
              >
                {cancellingId === item.id
                  ? en.reminders.cancellingButton
                  : en.reminders.cancelConfirmButton}
              </button>
              <button
                type="button"
                disabled={cancellingId === item.id}
                onClick={() => setConfirmCancelId(null)}
                className="inline-flex min-h-10 items-center justify-center rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
              >
                {en.reminders.closeButton}
              </button>
            </div>
          </div>
        ) : null}
      </article>
    );
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {en.reminders.title}
          </h1>
          <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.reminders.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/reminders/preferences"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{en.reminders.preferencesLink}</span>
          </Link>
          {!showAddForm ? (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setFieldErrors({});
                setShowAddForm(true);
              }}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.reminders.addButton}</span>
            </button>
          ) : null}
        </div>
      </section>

      <div aria-live="polite" className="space-y-2">
        {statusNotice ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusNotice}</span>
          </div>
        ) : null}

        {pastDateNotice ? (
          <div className="rounded-2xl border border-[#5B21B6]/25 bg-[var(--surface-lilac)] px-4 py-3 text-sm font-semibold text-[var(--brand-plum)]">
            {pastDateNotice}
          </div>
        ) : null}

        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{actionError}</span>
          </div>
        ) : null}
      </div>

      {/* Add Reminder Form */}
      {showAddForm ? (
        <section className="mh-card p-5">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.reminders.formHeading}
          </h2>
          <form
            onSubmit={handleCreateSubmit}
            noValidate
            className="mt-4 space-y-4"
          >
            <div>
              <label
                htmlFor="rem-target"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.reminders.targetLabel}
              </label>
              <select
                id="rem-target"
                value={selectedTargetKey}
                onChange={(e) => setSelectedTargetKey(e.target.value)}
                className="mh-input mt-1"
              >
                {targetOptions.map((opt) => (
                  <option key={opt.key} value={opt.key}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="rem-title"
                className="block text-xs font-semibold text-[var(--brand-plum)]"
              >
                {en.reminders.titleLabel}
              </label>
              <input
                id="rem-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={en.reminders.titlePlaceholder}
                aria-invalid={Boolean(fieldErrors.title?.length)}
                className="mh-input mt-1"
              />
              {fieldErrors.title?.length ? (
                <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                  {fieldErrors.title[0]}
                </p>
              ) : null}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="rem-date"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminders.dateLabel}
                </label>
                <input
                  id="rem-date"
                  type="date"
                  required
                  value={visitDate}
                  onChange={(e) => setVisitDate(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.visitScheduledFor?.length)}
                  className="mh-input mt-1"
                />
              </div>
              <div>
                <label
                  htmlFor="rem-time"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.reminders.timeLabel}
                </label>
                <input
                  id="rem-time"
                  type="time"
                  required
                  value={visitTime}
                  onChange={(e) => setVisitTime(e.target.value)}
                  className="mh-input mt-1"
                />
              </div>
            </div>
            {fieldErrors.visitScheduledFor?.length ? (
              <p className="text-xs font-semibold text-[var(--status-error-ink)]">
                {fieldErrors.visitScheduledFor[0]}
              </p>
            ) : null}

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="submit"
                disabled={creating}
                className="mh-btn-primary flex-1 text-sm"
              >
                {creating
                  ? en.reminders.savingButton
                  : en.reminders.saveButton}
              </button>
              <button
                type="button"
                disabled={creating}
                onClick={() => setShowAddForm(false)}
                className="mh-btn-secondary text-sm"
              >
                {en.reminders.closeButton}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* 1. Upcoming */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-[var(--brand-plum)]">
          {en.reminders.groups.UPCOMING} ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <div className="mh-card-soft p-5 text-sm text-[var(--text-muted)]">
            {en.reminders.emptyUpcoming}
          </div>
        ) : (
          <div className="space-y-3">{upcoming.map(renderReminderCard)}</div>
        )}
      </section>

      {/* 2. Marked done */}
      {markedDone.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.reminders.groups.MARKED_DONE} ({markedDone.length})
          </h2>
          <div className="space-y-3">{markedDone.map(renderReminderCard)}</div>
        </section>
      ) : null}

      {/* 3. Date passed */}
      {datePassed.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.reminders.groups.DATE_PASSED} ({datePassed.length})
          </h2>
          <div className="space-y-3">{datePassed.map(renderReminderCard)}</div>
        </section>
      ) : null}

      {/* 4. Cancelled */}
      {cancelled.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.reminders.groups.CANCELLED} ({cancelled.length})
          </h2>
          <div className="space-y-3">{cancelled.map(renderReminderCard)}</div>
        </section>
      ) : null}

      {/* Collapsible Rescheduled History */}
      {rescheduled.length > 0 ? (
        <section className="mh-card-soft p-4">
          <button
            type="button"
            onClick={() => setShowRescheduledHistory((prev) => !prev)}
            aria-expanded={showRescheduledHistory}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
          >
            {showRescheduledHistory ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {en.reminders.groups.RESCHEDULED} ({rescheduled.length})
            </span>
          </button>
          {showRescheduledHistory ? (
            <div className="mt-3 space-y-3">
              {rescheduled.map(renderReminderCard)}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
