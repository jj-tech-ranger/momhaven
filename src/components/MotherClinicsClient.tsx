"use client";

import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  MapPin,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { RelationshipState } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

export interface ClinicDirectoryItem {
  id: string;
  name: string;
  kmhfrCode: string | null;
  locationSummary: string;
  relationshipId: string | null;
  latestState: RelationshipState | "NONE";
  requestedAt: string | null;
}

interface MotherClinicsClientProps {
  clinics: ReadonlyArray<ClinicDirectoryItem>;
}

interface ApiErrorPayload {
  error?: {
    message?: string;
  };
}

export function MotherClinicsClient({ clinics }: MotherClinicsClientProps) {
  const router = useRouter();

  const [query, setQuery] = useState("");
  const [pendingClinicId, setPendingClinicId] = useState<string | null>(null);
  const [confirmEndId, setConfirmEndId] = useState<string | null>(null);
  const [endingRelId, setEndingRelId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const filteredClinics = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return clinics;
    }
    return clinics.filter((clinic) => {
      const haystack = `${clinic.name} ${clinic.locationSummary} ${clinic.kmhfrCode ?? ""}`.toLowerCase();
      return haystack.includes(normalized);
    });
  }, [clinics, query]);

  async function handleRequestConnection(clinicId: string) {
    if (pendingClinicId) {
      return;
    }

    setPendingClinicId(clinicId);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch("/api/relationships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ clinicId }),
      });

      if (response.ok) {
        setStatusMessage(en.clinics.requestSentNotice);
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
      setPendingClinicId(null);
    }
  }

  async function handleEndConnection(relationshipId: string) {
    if (endingRelId) {
      return;
    }

    setEndingRelId(relationshipId);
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
        setStatusMessage(en.clinics.endedNotice);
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
      setEndingRelId(null);
    }
  }

  return (
    <div className="space-y-5">
      <Link
        href="/profile"
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.clinics.backToProfile}</span>
      </Link>

      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.clinics.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.clinics.subtitle}
        </p>
      </section>

      <div>
        <label htmlFor="clinic-search" className="sr-only">
          {en.clinics.searchLabel}
        </label>
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
            aria-hidden="true"
          />
          <input
            id="clinic-search"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={en.clinics.searchPlaceholder}
            className="mh-input pl-10"
          />
        </div>
      </div>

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

      {filteredClinics.length === 0 ? (
        <section className="mh-card p-6 text-center">
          <h2 className="text-base font-bold text-[var(--brand-plum)]">
            {en.clinics.noResultsTitle}
          </h2>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            {en.clinics.noResultsBody}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {filteredClinics.map((clinic) => {
            const state = clinic.latestState;
            const canRequest = state !== "PENDING" && state !== "APPROVED";
            const isApproved =
              state === "APPROVED" && clinic.relationshipId !== null;
            const isConfirmingEnd =
              isApproved && confirmEndId === clinic.relationshipId;

            return (
              <article key={clinic.id} className="mh-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
                      <Building2 className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <div>
                      <h2 className="text-base font-bold text-[var(--brand-plum)]">
                        {clinic.name}
                      </h2>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{clinic.locationSummary}</span>
                      </p>
                      {clinic.kmhfrCode ? (
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {en.clinics.codePrefix} {clinic.kmhfrCode}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                      state === "APPROVED"
                        ? "border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-ink)]"
                        : state === "PENDING"
                          ? "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                          : "bg-[var(--surface-lilac)] text-[var(--brand-plum)]"
                    }`}
                  >
                    {en.clinics.status[state]}
                  </span>
                </div>

                {state === "PENDING" ? (
                  <p className="mt-3 rounded-xl bg-[var(--surface-lilac)] px-3.5 py-2.5 text-xs font-medium leading-relaxed text-[var(--brand-plum)]">
                    {en.clinics.pendingNote}
                  </p>
                ) : null}

                {canRequest ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      disabled={pendingClinicId !== null}
                      onClick={() => handleRequestConnection(clinic.id)}
                      className="mh-btn-primary w-full text-sm"
                    >
                      {pendingClinicId === clinic.id
                        ? en.clinics.requestingButton
                        : en.clinics.requestButton}
                    </button>
                  </div>
                ) : null}

                {isApproved && clinic.relationshipId ? (
                  <div className="mt-4 space-y-3">
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <Link
                        href="/sharing"
                        className="mh-btn-primary flex-1 text-sm"
                      >
                        {en.clinics.manageSharingButton}
                      </Link>
                      {!isConfirmingEnd ? (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmEndId(clinic.relationshipId)
                          }
                          className="inline-flex min-h-12 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2.5 text-sm font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
                        >
                          {en.clinics.endConnectionButton}
                        </button>
                      ) : null}
                    </div>

                    {isConfirmingEnd ? (
                      <div className="rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
                        <h3 className="text-sm font-bold text-[var(--status-error-ink)]">
                          {en.clinics.endConfirmHeading}
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--status-error-ink)]">
                          {en.clinics.endConfirmBody}
                        </p>
                        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            disabled={endingRelId !== null}
                            onClick={() =>
                              handleEndConnection(clinic.relationshipId!)
                            }
                            className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#991B1B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
                          >
                            {endingRelId === clinic.relationshipId
                              ? en.clinics.endingButton
                              : en.clinics.endConfirmButton}
                          </button>
                          <button
                            type="button"
                            disabled={endingRelId !== null}
                            onClick={() => setConfirmEndId(null)}
                            className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                          >
                            {en.clinics.cancelButton}
                          </button>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
