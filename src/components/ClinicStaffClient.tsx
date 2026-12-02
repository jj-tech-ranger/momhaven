"use client";

import {
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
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
    fieldErrors?: Record<string, string[]>;
  };
}

export function ClinicStaffClient({ staff }: ClinicStaffClientProps) {
  const router = useRouter();

  const [showAddForm, setShowAddForm] = useState(false);
  const [fullName, setFullName] = useState("");
  const [professionalTitle, setProfessionalTitle] = useState("");
  const [email, setEmail] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [addingStaff, setAddingStaff] = useState(false);
  const [addFieldErrors, setAddFieldErrors] = useState<
    Record<string, string[]>
  >({});

  const [confirmVerifierId, setConfirmVerifierId] = useState<string | null>(
    null,
  );
  const [assigningVerifierId, setAssigningVerifierId] = useState<string | null>(
    null,
  );

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const isBusy =
    addingStaff || removingId !== null || assigningVerifierId !== null;

  async function handleAddStaff(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) {
      return;
    }

    setAddingStaff(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setAddFieldErrors({});

    try {
      const response = await fetch("/api/clinic/staff", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          professionalTitle:
            professionalTitle.trim().length > 0
              ? professionalTitle.trim()
              : undefined,
          email: email.trim(),
          temporaryPassword,
        }),
      });

      if (response.ok) {
        setFullName("");
        setProfessionalTitle("");
        setEmail("");
        setTemporaryPassword("");
        setShowAddForm(false);
        setStatusMessage(en.clinicStaff.addedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorPayload | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
      setAddFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setAddingStaff(false);
    }
  }

  async function handleAssignVerifier(staffId: string) {
    if (isBusy) {
      return;
    }

    setAssigningVerifierId(staffId);
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const response = await fetch(`/api/clinic/staff/${staffId}/verifier`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });

      if (response.ok) {
        setConfirmVerifierId(null);
        setStatusMessage(en.clinicStaff.verifierAssignedNotice);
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
      setAssigningVerifierId(null);
    }
  }

  async function handleRemoveStaff(staffId: string) {
    if (isBusy) {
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
      setConfirmRemoveId(null);
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setRemovingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)] sm:text-3xl">
            {en.clinicStaff.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.clinicStaff.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowAddForm((prev) => !prev);
            setErrorMessage(null);
            setAddFieldErrors({});
          }}
          aria-expanded={showAddForm}
          className="mh-btn-primary gap-2 px-5 text-sm"
        >
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          <span>{en.clinicStaff.addButton}</span>
        </button>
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

      {showAddForm ? (
        <section className="mh-card p-6">
          <h2 className="text-lg font-bold text-[var(--brand-plum)]">
            {en.clinicStaff.addFormHeading}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            {en.clinicStaff.addFormSubtitle}
          </p>

          <form
            onSubmit={handleAddStaff}
            noValidate
            className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="staff-full-name"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.clinicStaff.fullNameLabel}
              </label>
              <input
                id="staff-full-name"
                name="fullName"
                type="text"
                required
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                placeholder={en.clinicStaff.fullNamePlaceholder}
                aria-invalid={Boolean(addFieldErrors.fullName?.length)}
                aria-describedby={
                  addFieldErrors.fullName?.length
                    ? "staff-full-name-error"
                    : undefined
                }
                className="mh-input mt-1.5"
              />
              {addFieldErrors.fullName?.length ? (
                <p
                  id="staff-full-name-error"
                  className="mt-1 text-xs font-medium text-[var(--status-error-ink)]"
                >
                  {addFieldErrors.fullName[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="staff-professional-title"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.clinicStaff.professionalTitleLabel}
              </label>
              <input
                id="staff-professional-title"
                name="professionalTitle"
                type="text"
                value={professionalTitle}
                onChange={(event) => setProfessionalTitle(event.target.value)}
                placeholder={en.clinicStaff.professionalTitlePlaceholder}
                aria-invalid={Boolean(addFieldErrors.professionalTitle?.length)}
                aria-describedby={
                  addFieldErrors.professionalTitle?.length
                    ? "staff-professional-title-error"
                    : undefined
                }
                className="mh-input mt-1.5"
              />
              {addFieldErrors.professionalTitle?.length ? (
                <p
                  id="staff-professional-title-error"
                  className="mt-1 text-xs font-medium text-[var(--status-error-ink)]"
                >
                  {addFieldErrors.professionalTitle[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="staff-email"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.clinicStaff.emailLabel}
              </label>
              <input
                id="staff-email"
                name="email"
                type="email"
                autoComplete="off"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={en.clinicStaff.emailPlaceholder}
                aria-invalid={Boolean(addFieldErrors.email?.length)}
                aria-describedby={
                  addFieldErrors.email?.length ? "staff-email-error" : undefined
                }
                className="mh-input mt-1.5"
              />
              {addFieldErrors.email?.length ? (
                <p
                  id="staff-email-error"
                  className="mt-1 text-xs font-medium text-[var(--status-error-ink)]"
                >
                  {addFieldErrors.email[0]}
                </p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="staff-temp-password"
                className="block text-sm font-semibold text-[var(--brand-plum)]"
              >
                {en.clinicStaff.tempPasswordLabel}
              </label>
              <input
                id="staff-temp-password"
                name="temporaryPassword"
                type="password"
                autoComplete="new-password"
                minLength={8}
                required
                value={temporaryPassword}
                onChange={(event) => setTemporaryPassword(event.target.value)}
                aria-invalid={Boolean(addFieldErrors.temporaryPassword?.length)}
                aria-describedby={
                  addFieldErrors.temporaryPassword?.length
                    ? "staff-temp-password-hint staff-temp-password-error"
                    : "staff-temp-password-hint"
                }
                className="mh-input mt-1.5"
              />
              <p
                id="staff-temp-password-hint"
                className="mt-1 text-xs text-[var(--text-muted)]"
              >
                {en.clinicStaff.tempPasswordHint}
              </p>
              {addFieldErrors.temporaryPassword?.length ? (
                <p
                  id="staff-temp-password-error"
                  className="mt-1 text-xs font-medium text-[var(--status-error-ink)]"
                >
                  {addFieldErrors.temporaryPassword[0]}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-2 pt-2 sm:col-span-2 sm:flex-row">
              <button
                type="submit"
                disabled={isBusy}
                className="mh-btn-primary px-6 text-sm"
              >
                {addingStaff
                  ? en.clinicStaff.addingButton
                  : en.clinicStaff.addSubmitButton}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setShowAddForm(false);
                  setAddFieldErrors({});
                }}
                className="mh-btn-secondary px-5 text-sm"
              >
                {en.clinicStaff.cancelButton}
              </button>
            </div>
          </form>
        </section>
      ) : null}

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
            const isConfirmingRemove = confirmRemoveId === member.id;
            const isConfirmingVerifier = confirmVerifierId === member.id;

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
                          <ShieldCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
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

                {member.isActive &&
                !isConfirmingRemove &&
                !isConfirmingVerifier ? (
                  <div className="mt-4 flex flex-wrap gap-2.5">
                    {!member.isDesignatedVerifier ? (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setConfirmRemoveId(null);
                          setConfirmVerifierId(member.id);
                        }}
                        className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--brand-purple)]/25 bg-[var(--surface-lilac)] px-5 py-2 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)] disabled:opacity-60"
                      >
                        <ShieldCheck
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>{en.clinicStaff.makeVerifierButton}</span>
                      </button>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setConfirmVerifierId(null);
                        setConfirmRemoveId(member.id);
                      }}
                      className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-5 py-2 text-xs font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)] disabled:opacity-60"
                    >
                      {en.clinicStaff.removeButton}
                    </button>
                  </div>
                ) : null}

                {member.isActive && isConfirmingVerifier ? (
                  <div className="mt-4 rounded-2xl border border-[var(--brand-purple)]/20 bg-[var(--surface-lilac)] p-4">
                    <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                      {en.clinicStaff.verifierConfirmHeading}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {en.clinicStaff.verifierConfirmBody}
                    </p>
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAssignVerifier(member.id)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--brand-purple)] px-5 py-2 text-xs font-semibold text-white hover:bg-[var(--brand-plum)] disabled:opacity-60"
                      >
                        {assigningVerifierId === member.id
                          ? en.clinicStaff.assigningVerifierButton
                          : en.clinicStaff.verifierConfirmButton}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmVerifierId(null)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                      >
                        {en.clinicStaff.cancelButton}
                      </button>
                    </div>
                  </div>
                ) : null}

                {member.isActive && isConfirmingRemove ? (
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
                        disabled={isBusy}
                        onClick={() => void handleRemoveStaff(member.id)}
                        className="inline-flex min-h-11 items-center justify-center rounded-full bg-[#991B1B] px-5 py-2 text-xs font-semibold text-white hover:bg-[#7F1D1D] disabled:opacity-60"
                      >
                        {removingId === member.id
                          ? en.clinicStaff.removingButton
                          : en.clinicStaff.removeConfirmButton}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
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
