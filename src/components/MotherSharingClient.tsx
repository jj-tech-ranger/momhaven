"use client";

import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Share2,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { GrantState, GrantTargetType } from "@/generated/prisma/client";
import { SHARING_NOTICE_VERSION } from "@/lib/consent";
import { en } from "@/lib/i18n";

export interface ApprovedClinicOption {
  relationshipId: string;
  clinicId: string;
  clinicName: string;
  locationSummary: string;
}

export interface ShareableTargetOption {
  targetType: GrantTargetType;
  targetId: string;
  label: string;
}

export interface SerializedGrantItem {
  id: string;
  clinicName: string;
  targetType: GrantTargetType;
  targetLabel: string;
  currentState: GrantState;
  grantedAt: string;
  revokedAt: string | null;
}

interface MotherSharingClientProps {
  approvedClinics: ReadonlyArray<ApprovedClinicOption>;
  targets: ReadonlyArray<ShareableTargetOption>;
  grants: ReadonlyArray<SerializedGrantItem>;
  sharingNoticeVersion?: string;
}

interface ApiErrorPayload {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function MotherSharingClient({
  approvedClinics,
  targets,
  grants,
  sharingNoticeVersion = SHARING_NOTICE_VERSION,
}: MotherSharingClientProps) {
  const router = useRouter();

  const activeGrants = grants.filter((grant) => grant.currentState === "ACTIVE");
  const pastGrants = grants.filter((grant) => grant.currentState !== "ACTIVE");

  const [relationshipId, setRelationshipId] = useState(
    approvedClinics[0]?.relationshipId ?? "",
  );
  const [selectedTargetKey, setSelectedTargetKey] = useState(
    targets[0] ? `${targets[0].targetType}:${targets[0].targetId}` : "",
  );
  const [acknowledged, setAcknowledged] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [showPastGrants, setShowPastGrants] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleShareSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    setFormError(null);
    setFieldErrors({});
    setStatusMessage(null);

    if (!acknowledged) {
      setFieldErrors({
        sharingNoticeAcknowledged: [en.sharing.acknowledgeRequired],
      });
      return;
    }

    const [targetType, targetId] = selectedTargetKey.split(":");
    if (!relationshipId || !targetType || !targetId) {
      setFormError(en.common.unexpectedError);
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/grants", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          relationshipId,
          targetType,
          targetId,
          sharingNoticeAcknowledged: true,
          sharingNoticeVersion,
        }),
      });

      if (response.ok) {
        setAcknowledged(false);
        setStatusMessage(en.sharing.sharedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      setFormError(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setFormError(en.common.networkError);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRevokeGrant(grantId: string) {
    if (revokingId) {
      return;
    }

    setRevokingId(grantId);
    setFormError(null);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/grants/${grantId}/revoke`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        setConfirmRevokeId(null);
        setStatusMessage(en.sharing.revokedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      setFormError(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setFormError(en.common.networkError);
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/profile"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.sharing.backToProfile}</span>
      </Link>

      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.sharing.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.sharing.subtitle}
        </p>
      </section>

      <div aria-live="polite" className="space-y-2">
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

      {/* Share a Record Form or Prerequisites */}
      {approvedClinics.length === 0 ? (
        <section className="mh-card p-6 text-center">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.sharing.needClinicTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            {en.sharing.needClinicBody}
          </p>
          <div className="mt-4">
            <Link href="/clinics" className="mh-btn-primary w-full text-sm">
              {en.sharing.goToClinicsCta}
            </Link>
          </div>
        </section>
      ) : targets.length === 0 ? (
        <section className="mh-card p-6 text-center">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.sharing.needRecordTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            {en.sharing.needRecordBody}
          </p>
          <div className="mt-4">
            <Link href="/journey" className="mh-btn-primary w-full text-sm">
              {en.sharing.goToJourneyCta}
            </Link>
          </div>
        </section>
      ) : (
        <section className="mh-card p-6">
          <div className="flex items-center gap-2.5">
            <div className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
              <Share2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {en.sharing.formHeading}
            </h2>
          </div>

          <form
            onSubmit={handleShareSubmit}
            noValidate
            className="mt-5 space-y-4"
          >
            <div>
              <label
                htmlFor="share-clinic-select"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.sharing.clinicLabel}
              </label>
              <select
                id="share-clinic-select"
                value={relationshipId}
                onChange={(event) => setRelationshipId(event.target.value)}
                className="mh-input mt-1.5"
              >
                {approvedClinics.map((clinic) => (
                  <option
                    key={clinic.relationshipId}
                    value={clinic.relationshipId}
                  >
                    {clinic.clinicName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="share-record-select"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.sharing.recordLabel}
              </label>
              <select
                id="share-record-select"
                value={selectedTargetKey}
                onChange={(event) => setSelectedTargetKey(event.target.value)}
                className="mh-input mt-1.5"
              >
                {targets.map((target) => {
                  const key = `${target.targetType}:${target.targetId}`;
                  return (
                    <option key={key} value={key}>
                      {target.label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Mandatory Sharing Notice Box */}
            <div className="rounded-2xl border border-[#5B21B6]/15 bg-[var(--surface-lilac)] p-4">
              <div className="flex items-start gap-2.5">
                <Info
                  className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-royal)]"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                    {en.sharing.noticeHeading}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--brand-plum)]">
                    {en.sharing.noticeBody}
                  </p>
                </div>
              </div>

              <label
                htmlFor="share-notice-ack"
                className="mt-3.5 flex cursor-pointer items-start gap-3 rounded-xl bg-white p-3 text-sm font-semibold text-[var(--brand-plum)]"
              >
                <input
                  id="share-notice-ack"
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(event) => setAcknowledged(event.target.checked)}
                  aria-invalid={Boolean(
                    fieldErrors.sharingNoticeAcknowledged?.length,
                  )}
                  className="mt-0.5 h-5 w-5 shrink-0 rounded accent-[#5B21B6]"
                />
                <span>{en.sharing.acknowledgeLabel}</span>
              </label>
              {fieldErrors.sharingNoticeAcknowledged?.length ? (
                <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--status-error-ink)]">
                  <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{fieldErrors.sharingNoticeAcknowledged[0]}</span>
                </p>
              ) : null}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || !acknowledged}
              className="mh-btn-primary w-full text-sm"
            >
              {isSubmitting
                ? en.sharing.submittingButton
                : en.sharing.submitButton}
            </button>
          </form>
        </section>
      )}

      {/* Active Grants List */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--brand-purple)]">
          {en.sharing.activeHeading}
        </h2>

        {activeGrants.length === 0 ? (
          <div className="mh-card-soft p-5 text-center">
            <p className="text-sm font-semibold text-[var(--brand-plum)]">
              {en.sharing.activeEmptyTitle}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {en.sharing.activeEmptyBody}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeGrants.map((grant) => {
              const isConfirming = confirmRevokeId === grant.id;
              return (
                <article key={grant.id} className="mh-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[var(--brand-plum)]">
                        {grant.clinicName}
                      </h3>
                      <p className="mt-0.5 text-sm font-medium text-[var(--text-charcoal)]">
                        {grant.targetLabel}
                      </p>
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {en.sharing.sharedSincePrefix} {grant.grantedAt}
                      </p>
                    </div>
                    <span className="inline-flex items-center rounded-full border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-1 text-xs font-semibold text-[var(--status-success-ink)]">
                      {en.sharing.status.ACTIVE}
                    </span>
                  </div>

                  {!isConfirming ? (
                    <div className="mt-4">
                      <button
                        type="button"
                        onClick={() => setConfirmRevokeId(grant.id)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2 text-xs font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
                      >
                        {en.sharing.stopSharingButton}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
                      <h4 className="text-sm font-bold text-[var(--status-error-ink)]">
                        {en.sharing.stopConfirmHeading}
                      </h4>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--status-error-ink)]">
                        {en.sharing.stopConfirmBody}
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={revokingId !== null}
                          onClick={() => handleRevokeGrant(grant.id)}
                          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#991B1B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
                        >
                          {revokingId === grant.id
                            ? en.sharing.stoppingButton
                            : en.sharing.stopConfirmButton}
                        </button>
                        <button
                          type="button"
                          disabled={revokingId !== null}
                          onClick={() => setConfirmRevokeId(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                        >
                          {en.sharing.cancelButton}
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

      {/* Collapsible Past / Revoked Grants */}
      {pastGrants.length > 0 ? (
        <section className="border-t border-[#230A49]/10 pt-4">
          <button
            type="button"
            onClick={() => setShowPastGrants((prev) => !prev)}
            aria-expanded={showPastGrants}
            className="inline-flex min-h-10 items-center gap-1.5 text-xs font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-plum)]"
          >
            {showPastGrants ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {en.sharing.pastHeading} ({pastGrants.length})
            </span>
          </button>

          {showPastGrants ? (
            <div className="mt-3 space-y-3">
              {pastGrants.map((grant) => (
                <article
                  key={grant.id}
                  className="rounded-2xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {grant.clinicName}
                    </h3>
                    <span className="inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                      {en.sharing.status[grant.currentState]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-medium text-[var(--text-charcoal)]">
                    {grant.targetLabel}
                  </p>
                  <p className="mt-1 text-xs text-[var(--brand-plum)]">
                    {en.sharing.sharedSincePrefix} {grant.grantedAt}
                    {grant.revokedAt
                      ? ` · ${en.sharing.endedOnPrefix} ${grant.revokedAt}`
                      : ""}
                  </p>
                </article>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
