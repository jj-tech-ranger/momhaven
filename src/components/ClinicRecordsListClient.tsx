"use client";

import {
  AlertCircle,
  ArrowRight,
  Baby,
  HeartPulse,
  RefreshCw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type {
  ChildSex,
  ChildState,
  PregnancyState,
  UserRole,
} from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { GestationalEstimate } from "@/lib/pregnancy";

interface GrantedPregnancyItem {
  grantId: string;
  pregnancyId: string;
  motherName: string;
  currentState: PregnancyState;
  grantedAt: string;
  activeDatingSummary: {
    lmpDate: string | null;
    eddDate: string | null;
    gestationalEstimate: GestationalEstimate | null;
  };
}

interface GrantedChildItem {
  grantId: string;
  childId: string;
  motherName: string;
  childName: string | null;
  sex: ChildSex;
  dateOfBirth: string;
  effectiveState: ChildState;
  grantedAt: string;
}

interface GrantedRecordsApiResponse {
  data?: {
    pregnancies: GrantedPregnancyItem[];
    children: GrantedChildItem[];
  };
  error?: {
    message?: string;
  };
}

interface ClinicRecordsListClientProps {
  userRole: UserRole;
}

export function ClinicRecordsListClient({
  userRole,
}: ClinicRecordsListClientProps) {
  const isAccountHolder = userRole === "CLINIC_ACCOUNT_HOLDER";
  const [pregnancies, setPregnancies] = useState<GrantedPregnancyItem[]>([]);
  const [children, setChildren] = useState<GrantedChildItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<403 | 500 | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  async function loadGrantedRecords() {
    setLoading(true);
    setErrorStatus(null);
    try {
      const response = await fetch("/api/clinic/granted-records", {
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
        .catch(() => null)) as GrantedRecordsApiResponse | null;
      if (!payload?.data) {
        setErrorStatus(500);
        return;
      }
      setPregnancies(payload.data.pregnancies);
      setChildren(payload.data.children);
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
        const response = await fetch("/api/clinic/granted-records", {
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
          .catch(() => null)) as GrantedRecordsApiResponse | null;
        if (cancelled) return;
        if (!payload?.data) {
          setErrorStatus(500);
          return;
        }
        setErrorStatus(null);
        setPregnancies(payload.data.pregnancies);
        setChildren(payload.data.children);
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

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredPregnancies = pregnancies.filter((item) =>
    normalizedQuery.length === 0
      ? true
      : item.motherName.toLowerCase().includes(normalizedQuery),
  );

  const filteredChildren = children.filter((item) => {
    if (normalizedQuery.length === 0) {
      return true;
    }
    const nameMatch = (item.childName ?? "")
      .toLowerCase()
      .includes(normalizedQuery);
    const motherMatch = item.motherName.toLowerCase().includes(normalizedQuery);
    return nameMatch || motherMatch;
  });

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
              {en.clinicRecords.title}
            </h1>
            {isAccountHolder ? (
              <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-3 py-1 text-xs font-semibold text-[var(--brand-plum)]">
                {en.clinicRecords.readOnlyBadge}
              </span>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-[var(--text-muted)]">
            {en.clinicRecords.subtitle}
          </p>
          {isAccountHolder ? (
            <p className="mt-1 text-xs font-medium text-[var(--brand-plum)]">
              {en.clinicRecords.readOnlyHint}
            </p>
          ) : null}
        </div>
      </section>

      <div aria-live="polite">
        {errorStatus === 403 ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3.5 text-sm font-medium text-[var(--status-error-ink)]"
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
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3.5 text-sm font-medium text-[var(--status-error-ink)]"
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
              onClick={() => void loadGrantedRecords()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en.clinicRecords.retryButton}</span>
            </button>
          </div>
        ) : null}
      </div>

      {!errorStatus ? (
        <>
          <div className="mh-card-soft p-4">
            <label
              htmlFor="clinic-records-search"
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {en.clinicRecords.searchLabel}
            </label>
            <div className="relative mt-1.5">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                id="clinic-records-search"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder={en.clinicRecords.searchPlaceholder}
                className="mh-input pl-10"
              />
            </div>
          </div>

          {loading ? (
            <div className="mh-card p-6 text-sm text-[var(--text-muted)]">
              {en.common.loading}
            </div>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              {/* Granted Pregnancies */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <HeartPulse
                    className="h-5 w-5 text-[var(--brand-purple)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                    {en.clinicRecords.pregnanciesHeading} (
                    {filteredPregnancies.length})
                  </h2>
                </div>

                {filteredPregnancies.length === 0 ? (
                  <div className="mh-card-soft p-6 text-sm text-[var(--text-muted)]">
                    {en.clinicRecords.pregnanciesEmpty}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredPregnancies.map((item) => (
                      <article key={item.grantId} className="mh-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-[var(--brand-plum)]">
                              {item.motherName}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {en.clinicRecords.sharedOnPrefix}{" "}
                              {item.grantedAt.slice(0, 10)}
                            </p>
                          </div>
                          <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                            {en.pregnancy.states[item.currentState]}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--text-charcoal)]">
                          {item.activeDatingSummary.gestationalEstimate ? (
                            <span className="font-semibold text-[var(--brand-plum)]">
                              {en.pregnancy.estimate.weekPrefix}{" "}
                              {
                                item.activeDatingSummary.gestationalEstimate
                                  .weeks
                              }{" "}
                              {en.pregnancy.estimate.estimateTag}
                            </span>
                          ) : null}
                          {item.activeDatingSummary.eddDate ? (
                            <span>
                              {en.journey.eddLabel}:{" "}
                              {item.activeDatingSummary.eddDate}
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-4">
                          <Link
                            href={`/clinic/pregnancies/${item.pregnancyId}`}
                            className="mh-btn-secondary w-full gap-2 text-xs"
                          >
                            <span>{en.clinicRecords.openRecordCta}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>

              {/* Granted Children */}
              <section className="space-y-3">
                <div className="flex items-center gap-2">
                  <Baby
                    className="h-5 w-5 text-[var(--brand-purple)]"
                    aria-hidden="true"
                  />
                  <h2 className="text-lg font-bold text-[var(--brand-plum)]">
                    {en.clinicRecords.childrenHeading} (
                    {filteredChildren.length})
                  </h2>
                </div>

                {filteredChildren.length === 0 ? (
                  <div className="mh-card-soft p-6 text-sm text-[var(--text-muted)]">
                    {en.clinicRecords.childrenEmpty}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredChildren.map((item) => (
                      <article key={item.grantId} className="mh-card p-5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="text-base font-bold text-[var(--brand-plum)]">
                              {item.childName ?? en.children.unnamedChild}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {en.clinicRecords.motherPrefix} {item.motherName}{" "}
                              · {en.children.bornOnLabel}: {item.dateOfBirth}
                            </p>
                          </div>
                          <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-semibold text-[var(--brand-plum)]">
                            {en.children.states[item.effectiveState]}
                          </span>
                        </div>

                        <p className="mt-2 text-xs text-[var(--text-muted)]">
                          {en.clinicRecords.sharedOnPrefix}{" "}
                          {item.grantedAt.slice(0, 10)}
                        </p>

                        <div className="mt-4">
                          <Link
                            href={`/clinic/children/${item.childId}`}
                            className="mh-btn-secondary w-full gap-2 text-xs"
                          >
                            <span>{en.clinicRecords.openRecordCta}</span>
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
