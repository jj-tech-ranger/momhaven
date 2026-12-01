"use client";

import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type {
  CorrectionRequestState,
  GrantTargetType,
  RecordType,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

interface ClinicCorrectionRequestRow {
  id: string;
  motherId: string;
  motherName: string;
  targetEntryId: string;
  targetRecordType: RecordType;
  targetType: GrantTargetType;
  targetId: string;
  targetEventDate: string | null;
  note: string;
  status: CorrectionRequestState;
  linkedCorrectionEntryId: string | null;
  resolvedByName: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

interface ApiErrorShape {
  error?: { message?: string };
}

export function ClinicCorrectionRequestsClient() {
  const [requests, setRequests] = useState<ClinicCorrectionRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<403 | 500 | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeclineId, setConfirmDeclineId] = useState<string | null>(null);
  const [decliningId, setDecliningId] = useState<string | null>(null);

  async function loadRequests() {
    setLoading(true);
    setErrorStatus(null);
    try {
      const response = await fetch("/api/clinic/correction-requests", {
        method: "GET",
        cache: "no-store",
      });
      if (response.status === 403) {
        setErrorStatus(403);
        return;
      }
      if (!response.ok) {
        setErrorStatus(500);
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as {
        data?: { requests: ClinicCorrectionRequestRow[] };
      } | null;
      if (!payload?.data) {
        setErrorStatus(500);
        return;
      }
      setRequests(payload.data.requests);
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
        const response = await fetch("/api/clinic/correction-requests", {
          method: "GET",
          cache: "no-store",
        });
        if (cancelled) return;
        if (response.status === 403) {
          setErrorStatus(403);
          return;
        }
        if (!response.ok) {
          setErrorStatus(500);
          return;
        }
        const payload = (await response
          .json()
          .catch(() => null)) as {
          data?: { requests: ClinicCorrectionRequestRow[] };
        } | null;
        if (cancelled) return;
        if (!payload?.data) {
          setErrorStatus(500);
          return;
        }
        setErrorStatus(null);
        setRequests(payload.data.requests);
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

  async function handleDecline(requestId: string) {
    if (decliningId) return;
    setDecliningId(requestId);
    setActionError(null);
    setStatusNotice(null);

    try {
      const response = await fetch(
        `/api/clinic/correction-requests/${requestId}/decline`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      if (response.ok) {
        setConfirmDeclineId(null);
        setStatusNotice(en.clinicCorrections.declinedNotice);
        await loadRequests();
        return;
      }
      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setActionError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setActionError(en.common.networkError);
    } finally {
      setDecliningId(null);
    }
  }

  const openRequests = requests.filter((req) => req.status === "OPEN");
  const resolvedRequests = requests.filter((req) => req.status !== "OPEN");

  function buildTargetHref(req: ClinicCorrectionRequestRow): string {
    const base =
      req.targetType === "PREGNANCY"
        ? `/clinic/pregnancies/${req.targetId}`
        : `/clinic/children/${req.targetId}`;
    return `${base}?correctEntry=${encodeURIComponent(req.targetEntryId)}&requestId=${encodeURIComponent(req.id)}`;
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.clinicCorrections.title}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
          {en.clinicCorrections.subtitle}
        </p>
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
              onClick={() => void loadRequests()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicRecords.retryButton}</span>
            </button>
          </div>
        ) : null}
      </div>

      {!errorStatus ? (
        loading ? (
          <div className="mh-card p-6 text-sm text-[var(--text-muted)]">
            {en.common.loading}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Open Requests */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                {en.clinicCorrections.openHeading} ({openRequests.length})
              </h2>

              {openRequests.length === 0 ? (
                <div className="mh-card-soft p-6 text-sm text-[var(--text-muted)]">
                  {en.clinicCorrections.openEmpty}
                </div>
              ) : (
                <div className="space-y-4">
                  {openRequests.map((req) => {
                    const isDeclineConfirmOpen = confirmDeclineId === req.id;
                    return (
                      <article key={req.id} className="mh-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-[var(--brand-plum)]">
                              {req.motherName}
                            </h3>
                            <p className="mt-0.5 text-xs font-semibold text-[var(--brand-purple)]">
                              {
                                en.clinicCorrections.recordTypes[
                                  req.targetRecordType
                                ]
                              }{" "}
                              · {en.clinicCorrections.requestedOnPrefix}{" "}
                              {req.createdAt.slice(0, 10)}
                            </p>
                          </div>
                          <span className="inline-flex items-center rounded-full bg-[var(--brand-purple)] px-3 py-0.5 text-xs font-semibold text-white">
                            {en.clinicCorrections.status[req.status]}
                          </span>
                        </div>

                        <p className="mt-3 rounded-2xl bg-[var(--surface-lilac)]/70 p-3.5 text-sm text-[var(--text-charcoal)]">
                          {req.note}
                        </p>

                        {!isDeclineConfirmOpen ? (
                          <div className="mt-4 flex flex-wrap gap-2.5">
                            <Link
                              href={buildTargetHref(req)}
                              className="mh-btn-primary gap-2 text-xs"
                            >
                              <span>
                                {en.clinicCorrections.openRecordAndCorrectCta}
                              </span>
                              <ArrowRight
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                            </Link>
                            <button
                              type="button"
                              onClick={() => {
                                setActionError(null);
                                setConfirmDeclineId(req.id);
                              }}
                              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#230A49]/20 bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                            >
                              {en.clinicCorrections.declineButton}
                            </button>
                          </div>
                        ) : (
                          <div className="mt-4 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)] p-4">
                            <p className="text-xs font-bold text-[var(--brand-plum)]">
                              {en.clinicCorrections.declineConfirmHeading}
                            </p>
                            <p className="mt-1 text-xs text-[var(--text-muted)]">
                              {en.clinicCorrections.declineConfirmBody}
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={decliningId === req.id}
                                onClick={() => void handleDecline(req.id)}
                                className="inline-flex min-h-10 items-center justify-center rounded-full bg-[var(--brand-plum)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
                              >
                                {decliningId === req.id
                                  ? en.clinicCorrections.decliningButton
                                  : en.clinicCorrections.declineConfirmButton}
                              </button>
                              <button
                                type="button"
                                disabled={decliningId === req.id}
                                onClick={() => setConfirmDeclineId(null)}
                                className="mh-btn-secondary text-xs"
                              >
                                {en.clinicCorrections.cancelButton}
                              </button>
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Resolved Requests */}
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                {en.clinicCorrections.resolvedHeading} (
                {resolvedRequests.length})
              </h2>

              {resolvedRequests.length === 0 ? (
                <div className="mh-card-soft p-6 text-sm text-[var(--text-muted)]">
                  {en.clinicCorrections.resolvedEmpty}
                </div>
              ) : (
                <div className="space-y-3">
                  {resolvedRequests.map((req) => (
                    <article key={req.id} className="mh-card-soft p-5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                            {req.motherName} ·{" "}
                            {
                              en.clinicCorrections.recordTypes[
                                req.targetRecordType
                              ]
                            }
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {en.clinicCorrections.requestedOnPrefix}{" "}
                            {req.createdAt.slice(0, 10)}
                            {req.resolvedAt
                              ? ` · ${en.clinicCorrections.resolvedOnPrefix} ${req.resolvedAt.slice(0, 10)}`
                              : ""}
                            {req.resolvedByName
                              ? ` · ${en.clinicCorrections.resolvedByPrefix} ${req.resolvedByName}`
                              : ""}
                          </p>
                        </div>
                        <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                          {en.clinicCorrections.status[req.status]}
                        </span>
                      </div>
                      <p className="mt-2.5 text-xs text-[var(--text-charcoal)]">
                        {req.note}
                      </p>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )
      ) : null}
    </div>
  );
}
