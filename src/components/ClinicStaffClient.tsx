"use client";

import { AlertCircle, CheckCircle2, ShieldCheck, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { en } from "@/lib/i18n";

export interface ClinicStaffMember {
  id: string;
  fullName: string;
  email: string;
  isDesignatedVerifier: boolean;
  isActive: boolean;
  removedDate: string | null;
}

interface ClinicStaffClientProps {
  staff: ReadonlyArray<ClinicStaffMember>;
}

interface ApiErrorPayload {
  error?: {
    message?: string;
  };
}

export function ClinicStaffClient({ staff }: ClinicStaffClientProps) {
  const router = useRouter();

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleRemoveStaff(staffId: string) {
    if (removingId) {
      return;
    }

    setRemovingId(staffId);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/clinic/staff/${staffId}/remove`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        setConfirmRemoveId(null);
        setStatusMessage(en.clinicStaff.removedNotice);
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
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
          {en.clinicStaff.title}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.clinicStaff.subtitle}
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

      {staff.length === 0 ? (
        <section className="mh-card-soft p-6 text-center">
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--surface-lavender)] text-[var(--brand-royal)]">
            <Users className="h-5 w-5" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-sm font-bold text-[var(--brand-plum)]">
            {en.clinicStaff.emptyTitle}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {en.clinicStaff.emptyBody}
          </p>
        </section>
      ) : (
        <div className="space-y-4">
          {staff.map((member) => {
            const isConfirming = confirmRemoveId === member.id;

            return (
              <article key={member.id} className="mh-card p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[var(--brand-plum)]">
                        {member.fullName}
                      </h2>
                      {member.isDesignatedVerifier ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--brand-purple)] px-2.5 py-0.5 text-xs font-semibold text-white">
                          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{en.clinicHome.designatedVerifierBadge}</span>
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 break-all text-sm text-[var(--text-muted)]">
                      {member.email}
                    </p>
                    {member.removedDate ? (
                      <p className="mt-1 text-xs text-[var(--text-muted)]">
                        {en.clinicStaff.removedOnPrefix} {member.removedDate}
                      </p>
                    ) : null}
                  </div>

                  <span
                    className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${
                      member.isActive
                        ? "border border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-ink)]"
                        : "bg-[var(--surface-lilac)] text-[var(--brand-plum)]"
                    }`}
                  >
                    {member.isActive
                      ? en.clinicStaff.statusActive
                      : en.clinicStaff.statusRemoved}
                  </span>
                </div>

                {member.isActive && !isConfirming ? (
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => setConfirmRemoveId(member.id)}
                      className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2 text-xs font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
                    >
                      {en.clinicStaff.removeButton}
                    </button>
                  </div>
                ) : null}

                {member.isActive && isConfirming ? (
                  <div className="mt-4 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
                    <h3 className="text-sm font-bold text-[var(--status-error-ink)]">
                      {en.clinicStaff.removeConfirmHeading}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--status-error-ink)]">
                      {en.clinicStaff.removeConfirmBody}
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={removingId !== null}
                        onClick={() => handleRemoveStaff(member.id)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#991B1B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
                      >
                        {removingId === member.id
                          ? en.clinicStaff.removingButton
                          : en.clinicStaff.removeConfirmButton}
                      </button>
                      <button
                        type="button"
                        disabled={removingId !== null}
                        onClick={() => setConfirmRemoveId(null)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                      >
                        {en.clinicStaff.cancelButton}
                      </button>
                    </div>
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
