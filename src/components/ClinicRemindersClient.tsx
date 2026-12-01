"use client";

import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Plus,
  RefreshCw,
} from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import type {
  ChildState,
  GrantTargetType,
  PregnancyState,
  ReminderPlanState,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

interface ClinicReminderRow {
  id: string;
  motherName: string;
  targetType: GrantTargetType;
  targetId: string;
  targetLabel: string;
  title: string;
  visitScheduledFor: string;
  visitDateIso: string;
  notifyAt: string;
  state: ReminderPlanState;
  creatorName: string;
  motherCompleted: boolean;
  motherCompletedAt: string | null;
  clinicAttendances: Array<{
    id: string;
    clinicId: string;
    staffName: string;
    attendedAt: string;
    recordedAt: string;
  }>;
  createdAt: string;
}

interface GrantedRecordsPayload {
  data?: {
    pregnancies: Array<{
      pregnancyId: string;
      motherName: string;
      currentState: PregnancyState;
    }>;
    children: Array<{
      childId: string;
      motherName: string;
      childName: string | null;
      effectiveState: ChildState;
    }>;
  };
}

interface GrantedTargetOption {
  key: string;
  targetType: "PREGNANCY" | "CHILD";
  targetId: string;
  label: string;
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

function formatNairobiTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

function formatNairobiDate(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return isoTimestamp.slice(0, 10);
  }
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

function buildTargetOptions(
  payload: GrantedRecordsPayload | null,
): GrantedTargetOption[] {
  if (!payload?.data) {
    return [];
  }
  const options: GrantedTargetOption[] = [];
  for (const p of payload.data.pregnancies) {
    if (p.currentState === "ACTIVE") {
      options.push({
        key: `PREGNANCY:${p.pregnancyId}`,
        targetType: "PREGNANCY",
        targetId: p.pregnancyId,
        label: `${p.motherName} · ${en.reminders.targetPregnancyPrefix}`,
      });
    }
  }
  for (const c of payload.data.children) {
    if (c.effectiveState === "ACTIVE") {
      const childLabel = c.childName ?? en.children.unnamedChild;
      options.push({
        key: `CHILD:${c.childId}`,
        targetType: "CHILD",
        targetId: c.childId,
        label: `${c.motherName} · ${en.reminders.targetChildPrefix}: ${childLabel}`,
      });
    }
  }
  return options;
}

export function ClinicRemindersClient() {
  const [reminders, setReminders] = useState<ClinicReminderRow[]>([]);
  const [targetOptions, setTargetOptions] = useState<GrantedTargetOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<403 | 500 | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Add next-visit reminder form
  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedTargetKey, setSelectedTargetKey] = useState("");
  const [title, setTitle] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [visitTime, setVisitTime] = useState("09:00");
  const [creating, setCreating] = useState(false);

  // Record attendance busy tracker
  const [recordingId, setRecordingId] = useState<string | null>(null);

  async function reload() {
    setLoading(true);
    setErrorStatus(null);
    try {
      const [remRes, grantsRes] = await Promise.all([
        fetch("/api/clinic/reminders", { method: "GET", cache: "no-store" }),
        fetch("/api/clinic/granted-records", {
          method: "GET",
          cache: "no-store",
        }),
      ]);

      if (remRes.status === 403 || grantsRes.status === 403) {
        setErrorStatus(403);
        return;
      }
      if (!remRes.ok || !grantsRes.ok) {
        setErrorStatus(500);
        return;
      }

      const [remPayload, grantsPayload] = (await Promise.all([
        remRes.json().catch(() => null),
        grantsRes.json().catch(() => null),
      ])) as [
        { data?: { reminders: ClinicReminderRow[] } } | null,
        GrantedRecordsPayload | null,
      ];

      if (!remPayload?.data) {
        setErrorStatus(500);
        return;
      }

      const options = buildTargetOptions(grantsPayload);
      setReminders(remPayload.data.reminders);
      setTargetOptions(options);
      setSelectedTargetKey((current) =>
        current && options.some((o) => o.key === current)
          ? current
          : (options[0]?.key ?? ""),
      );
    } catch {
      setErrorStatus(500);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const [remRes, grantsRes] = await Promise.all([
          fetch("/api/clinic/reminders", { method: "GET", cache: "no-store" }),
          fetch("/api/clinic/granted-records", {
            method: "GET",
            cache: "no-store",
          }),
        ]);
        if (cancelled) return;

        if (remRes.status === 403 || grantsRes.status === 403) {
          setErrorStatus(403);
          return;
        }
        if (!remRes.ok || !grantsRes.ok) {
          setErrorStatus(500);
          return;
        }

        const [remPayload, grantsPayload] = (await Promise.all([
          remRes.json().catch(() => null),
          grantsRes.json().catch(() => null),
        ])) as [
          { data?: { reminders: ClinicReminderRow[] } } | null,
          GrantedRecordsPayload | null,
        ];
        if (cancelled) return;

        if (!remPayload?.data) {
          setErrorStatus(500);
          return;
        }

        const options = buildTargetOptions(grantsPayload);
        setErrorStatus(null);
        setReminders(remPayload.data.reminders);
        setTargetOptions(options);
        setSelectedTargetKey(options[0]?.key ?? "");
      } catch {
        if (!cancelled) {
          setErrorStatus(500);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleCreateReminder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;

    const chosen =
      targetOptions.find((o) => o.key === selectedTargetKey) ??
      targetOptions[0];
    if (!chosen) return;

    setCreating(true);
    setActionError(null);
    setStatusNotice(null);

    try {
      const timePart = visitTime.trim().length > 0 ? visitTime.trim() : "09:00";
      const isoDateTime =
        visitDate.trim().length > 0
          ? `${visitDate.trim()}T${timePart}:00+03:00`
          : "";

      const response = await fetch("/api/clinic/reminders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          targetType: chosen.targetType,
          targetId: chosen.targetId,
          title: title.trim(),
          visitScheduledFor: isoDateTime,
        }),
      });

      if (response.ok) {
        setShowAddForm(false);
        setTitle("");
        setVisitDate("");
        setVisitTime("09:00");
        setStatusNotice(en.clinicReminders.savedNotice);
        await reload();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setCreating(false);
    }
  }

  async function handleRecordAttendance(planId: string) {
    if (recordingId) return;
    setRecordingId(planId);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch(
        `/api/clinic/reminders/${planId}/attendance`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      );

      if (response.ok) {
        setStatusNotice(en.clinicReminders.attendanceSavedNotice);
        await reload();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setRecordingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.clinicReminders.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
            {en.clinicReminders.subtitle}
          </p>
        </div>

        {!errorStatus && !showAddForm ? (
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setShowAddForm(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-royal)]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>{en.clinicReminders.addButton}</span>
          </button>
        ) : null}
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

        {errorStatus === 403 ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{en.clinicRecords.forbiddenError}</span>
          </div>
        ) : null}

        {errorStatus === 500 ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{en.clinicRecords.loadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void reload()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicRecords.retryButton}</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Add Next-Visit Reminder Form */}
      {!errorStatus && showAddForm ? (
        <section className="mh-card p-6">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.clinicReminders.formHeading}
          </h2>

          {targetOptions.length === 0 ? (
            <div className="mt-4 space-y-3">
              <p className="text-sm text-[var(--text-muted)]">
                {en.clinicReminders.noGrantedTargets}
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="mh-btn-secondary text-xs"
              >
                {en.clinicReminders.cancelButton}
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleCreateReminder}
              noValidate
              className="mt-4 space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="clinic-rem-target"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.clinicReminders.targetLabel}
                  </label>
                  <select
                    id="clinic-rem-target"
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
                    htmlFor="clinic-rem-title"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.clinicReminders.titleLabel}
                  </label>
                  <input
                    id="clinic-rem-title"
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={en.clinicReminders.titlePlaceholder}
                    className="mh-input mt-1"
                  />
                </div>

                <div>
                  <label
                    htmlFor="clinic-rem-date"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.clinicReminders.dateLabel}
                  </label>
                  <input
                    id="clinic-rem-date"
                    type="date"
                    required
                    value={visitDate}
                    onChange={(e) => setVisitDate(e.target.value)}
                    className="mh-input mt-1"
                  />
                </div>

                <div>
                  <label
                    htmlFor="clinic-rem-time"
                    className="block text-xs font-semibold text-[var(--brand-plum)]"
                  >
                    {en.clinicReminders.timeLabel}
                  </label>
                  <input
                    id="clinic-rem-time"
                    type="time"
                    required
                    value={visitTime}
                    onChange={(e) => setVisitTime(e.target.value)}
                    className="mh-input mt-1"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={creating}
                  className="mh-btn-primary text-xs"
                >
                  {creating
                    ? en.clinicReminders.savingButton
                    : en.clinicReminders.saveButton}
                </button>
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => setShowAddForm(false)}
                  className="mh-btn-secondary text-xs"
                >
                  {en.clinicReminders.cancelButton}
                </button>
              </div>
            </form>
          )}
        </section>
      ) : null}

      {/* Own-Clinic Reminders List */}
      {!errorStatus ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.clinicReminders.listHeading} ({reminders.length})
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {en.clinicReminders.attendanceHint}
            </p>
          </div>

          {loading ? (
            <div className="mh-card p-6 text-sm text-[var(--text-muted)]">
              {en.common.loading}
            </div>
          ) : reminders.length === 0 ? (
            <div className="mh-card-soft p-6 text-sm text-[var(--text-muted)]">
              {en.clinicReminders.emptyList}
            </div>
          ) : (
            <div className="space-y-4">
              {reminders.map((plan) => {
                const hasAttendance = plan.clinicAttendances.length > 0;
                const canRecordAttendance =
                  !hasAttendance &&
                  plan.state !== "CANCELLED" &&
                  plan.state !== "SUPERSEDED";

                return (
                  <article key={plan.id} className="mh-card p-5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-bold text-[var(--brand-plum)]">
                          {plan.title}
                        </h3>
                        <p className="mt-0.5 text-xs font-semibold text-[var(--text-charcoal)]">
                          {plan.motherName} · {plan.targetLabel}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {plan.visitDateIso} ·{" "}
                          {formatNairobiTime(plan.visitScheduledFor)}{" "}
                          {en.reminders.eatLabel} ·{" "}
                          {en.pregnancy.provenance.authorPrefix}:{" "}
                          {plan.creatorName}
                        </p>
                      </div>
                      <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                        {en.clinicReminders.states[plan.state]}
                      </span>
                    </div>

                    {/* Separate Mother Marked Done vs Clinic Attendance indicators */}
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      {plan.motherCompleted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-lilac)] px-2.5 py-1 font-semibold text-[var(--brand-plum)]">
                          <CheckCircle2
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {en.clinicReminders.motherMarkedDoneBadge}
                            {plan.motherCompletedAt
                              ? ` (${formatNairobiDate(plan.motherCompletedAt)})`
                              : ""}
                          </span>
                        </span>
                      ) : null}

                      {plan.clinicAttendances.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-2.5 py-1 font-semibold text-[var(--status-success-ink)]"
                        >
                          <CalendarClock
                            className="h-3.5 w-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {en.clinicReminders.attendanceRecordedBadge} ·{" "}
                            {att.staffName} ({formatNairobiDate(att.attendedAt)}
                            )
                          </span>
                        </span>
                      ))}
                    </div>

                    {canRecordAttendance ? (
                      <div className="mt-4">
                        <button
                          type="button"
                          disabled={recordingId === plan.id}
                          onClick={() => void handleRecordAttendance(plan.id)}
                          className="mh-btn-secondary text-xs disabled:opacity-60"
                        >
                          {recordingId === plan.id
                            ? en.clinicReminders.recordingAttendanceButton
                            : en.clinicReminders.recordAttendanceButton}
                        </button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
