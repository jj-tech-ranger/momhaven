"use client";

import { AlertCircle, CheckCircle2, Clock, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { en } from "@/lib/i18n";

export interface PendingMotherRequest {
  id: string;
  motherName: string;
  requestedDate: string;
}

export interface ApprovedMotherConnection {
  id: string;
  motherName: string;
  dateOfBirth: string;
  email: string;
  phone: string | null;
  approvedDate: string | null;
  activeGrantCount: number;
}

interface ClinicRequestsClientProps {
  pending: ReadonlyArray<PendingMotherRequest>;
  approved: ReadonlyArray<ApprovedMotherConnection>;
}

interface ApiErrorPayload {
  error?: {
    message?: string;
  };
}

export function ClinicRequestsClient({
  pending,
  approved,
}: ClinicRequestsClientProps) {
  const router = useRouter();

  const [decidingKey, setDecidingKey] = useState<string | null>(null);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const [endingId, setEndingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleDecision(
    relationshipId: string,
    decision: "APPROVED" | "REJECTED",
  ) {
    if (decidingKey) {
      return;
    }

    setDecidingKey(`${relationshipId}:${decision}`);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(
        `/api/clinic/relationships/${relationshipId}/decision`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ decision }),
        },
      );

      if (response.ok) {
        setStatusMessage(
          decision === "APPROVED"
            ? en.clinicRequests.approvedNotice
            : en.clinicRequests.declinedNotice,
        );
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
      setDecidingKey(null);
    }
  }

  async function handleEndConnection(relationshipId: string) {
    if (endingId) {
      return;
    }

    setEndingId(relationshipId);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/relationships/${relationshipId}/end`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        setConfirmEndId(null);
        setStatusMessage(en.clinicRequests.endedNotice);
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
      setEndingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.clinicRequests.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.clinicRequests.subtitle}
        </p>
      </section>

      <div aria-live="polite" className="space-y-2">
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

        {statusMessage ? (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-4 py-3 text-sm font-medium text-[var(--status-success-ink)]">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{statusMessage}</span>
          </div>
        ) : null}
      </div>

      {/* Section 1: Pending Requests (AC-18 strict name + request date only) */}
      <section aria-labelledby="pending-requests-heading" className="space-y-4">
        <div>
          <h2
            id="pending-requests-heading"
            className="text-lg font-bold text-[var(--brand-plum)]"
          >
            {en.clinicRequests.pendingHeading} ({pending.length})
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {en.clinicRequests.pendingPrivacyNote}
          </p>
        </div>

        {pending.length === 0 ? (
          <div className="mh-card-soft p-6 text-center">
            <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-[var(--brand-plum)]">
              {en.clinicRequests.pendingEmptyTitle}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {en.clinicRequests.pendingEmptyBody}
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {pending.map((item) => (
              <article key={item.id} className="mh-card p-5">
                <h3 className="text-base font-bold text-[var(--brand-plum)]">
                  {item.motherName}
                </h3>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  {en.clinicRequests.requestedOnPrefix} {item.requestedDate}
                </p>

                <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    disabled={decidingKey !== null}
                    onClick={() => handleDecision(item.id, "APPROVED")}
                    className="mh-btn-primary flex-1 text-sm"
                  >
                    {decidingKey === `${item.id}:APPROVED`
                      ? en.clinicRequests.approvingButton
                      : en.clinicRequests.approveButton}
                  </button>
                  <button
                    type="button"
                    disabled={decidingKey !== null}
                    onClick={() => handleDecision(item.id, "REJECTED")}
                    className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)] disabled:opacity-60"
                  >
                    {decidingKey === `${item.id}:REJECTED`
                      ? en.clinicRequests.decliningButton
                      : en.clinicRequests.declineButton}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Section 2: Connected Mothers (APPROVED) */}
      <section aria-labelledby="connected-mothers-heading" className="space-y-4">
        <h2
          id="connected-mothers-heading"
          className="text-lg font-bold text-[var(--brand-plum)]"
        >
          {en.clinicRequests.connectedHeading} ({approved.length})
        </h2>

        {approved.length === 0 ? (
          <div className="mh-card-soft p-6 text-center">
            <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Users className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-[var(--brand-plum)]">
              {en.clinicRequests.connectedEmptyTitle}
            </h3>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {en.clinicRequests.connectedEmptyBody}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {approved.map((conn) => {
              const isConfirmingEnd = confirmEndId === conn.id;
              return (
                <article key={conn.id} className="mh-card p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold text-[var(--brand-plum)]">
                        {conn.motherName}
                      </h3>
                      {conn.approvedDate ? (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {en.clinicRequests.approvedOnPrefix}{" "}
                          {conn.approvedDate}
                        </p>
                      ) : null}
                    </div>
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
                      {conn.activeGrantCount === 1
                        ? en.clinicRequests.sharedRecordsSingular
                        : `${conn.activeGrantCount} ${en.clinicRequests.sharedRecordsPlural}`}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-[var(--surface-lilac)] p-4 text-sm sm:grid-cols-3">
                    <div>
                      <dt className="text-xs font-semibold text-[var(--brand-plum)]">
                        {en.clinicRequests.dobLabel}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                        {conn.dateOfBirth}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-[var(--brand-plum)]">
                        {en.clinicRequests.emailLabel}
                      </dt>
                      <dd className="mt-0.5 break-all font-medium text-[var(--text-charcoal)]">
                        {conn.email}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs font-semibold text-[var(--brand-plum)]">
                        {en.clinicRequests.phoneLabel}
                      </dt>
                      <dd className="mt-0.5 font-medium text-[var(--text-charcoal)]">
                        {conn.phone ?? en.profile.phoneNotProvided}
                      </dd>
                    </div>
                  </dl>

                  {!isConfirmingEnd ? (
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => setConfirmEndId(conn.id)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2 text-xs font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
                      >
                        {en.clinicRequests.endConnectionButton}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
                      <h4 className="text-sm font-bold text-[var(--status-error-ink)]">
                        {en.clinicRequests.endConfirmHeading}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--status-error-ink)]">
                        {en.clinicRequests.endConfirmBody}
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={endingId !== null}
                          onClick={() => handleEndConnection(conn.id)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#991B1B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
                        >
                          {endingId === conn.id
                            ? en.clinicRequests.endingButton
                            : en.clinicRequests.endConfirmButton}
                        </button>
                        <button
                          type="button"
                          disabled={endingId !== null}
                          onClick={() => setConfirmEndId(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                        >
                          {en.clinicRequests.cancelButton}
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
    </div>
  );
}
