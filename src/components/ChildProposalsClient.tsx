"use client";

import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import type { ChildSex, ProposalState } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";

export interface SerializedChildProposal {
  id: string;
  state: ProposalState;
  provisionalName: string | null;
  sex: ChildSex;
  birthDate: string;
}

interface ChildProposalsClientProps {
  proposals: ReadonlyArray<SerializedChildProposal>;
}

interface ApiErrorShape {
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export function ChildProposalsClient({ proposals }: ChildProposalsClientProps) {
  const router = useRouter();
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Inline confirm form state
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [fullName, setFullName] = useState("");
  const [sex, setSex] = useState<"FEMALE" | "MALE" | "UNSPECIFIED">(
    "UNSPECIFIED",
  );
  const [birthWeightG, setBirthWeightG] = useState("");
  const [birthLengthCm, setBirthLengthCm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Two-step reject state
  const [rejectingId, setRejectingId] = useState<string | null>(null);

  function openConfirmForm(proposal: SerializedChildProposal) {
    setRejectingId(null);
    setConfirmingId(proposal.id);
    setFullName(proposal.provisionalName ?? "");
    setSex(proposal.sex);
    setBirthWeightG("");
    setBirthLengthCm("");
    setErrorMessage(null);
    setFieldErrors({});
  }

  async function handleConfirmSubmit(
    event: FormEvent<HTMLFormElement>,
    proposalId: string,
  ) {
    event.preventDefault();
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});
    setStatusNotice(null);

    try {
      const parsedWeight =
        birthWeightG.trim().length > 0 ? Number(birthWeightG.trim()) : null;
      const parsedLength =
        birthLengthCm.trim().length > 0 ? Number(birthLengthCm.trim()) : null;

      const response = await fetch(`/api/proposals/${proposalId}/decide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          decision: "CONFIRMED",
          fullName: fullName.trim().length > 0 ? fullName.trim() : null,
          sex,
          birthWeightG:
            parsedWeight !== null && Number.isFinite(parsedWeight)
              ? parsedWeight
              : null,
          birthLengthCm:
            parsedLength !== null && Number.isFinite(parsedLength)
              ? parsedLength
              : null,
        }),
      });

      if (response.ok) {
        setConfirmingId(null);
        setStatusNotice(en.children.confirmedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRejectConfirm(proposalId: string) {
    if (submitting) {
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    setFieldErrors({});
    setStatusNotice(null);

    try {
      const response = await fetch(`/api/proposals/${proposalId}/decide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decision: "REJECTED" }),
      });

      if (response.ok) {
        setRejectingId(null);
        setStatusNotice(en.children.rejectedNotice);
        router.refresh();
        return;
      }

      const payload = (await response
        .json()
        .catch(() => null)) as ApiErrorShape | null;
      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="text-lg font-bold text-[var(--brand-plum)]">
          {en.children.proposalsHeading}
        </h2>
        <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
          {en.children.proposalsSubtitle}
        </p>
      </div>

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

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-4 py-3 text-sm font-medium text-[var(--status-error-ink)]"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        ) : null}
      </div>

      <div className="space-y-4">
        {proposals.map((proposal) => {
          const isOnHold = proposal.state === "ON_HOLD";
          const isConfirmOpen = confirmingId === proposal.id;
          const isRejectOpen = rejectingId === proposal.id;

          return (
            <article
              key={proposal.id}
              className="rounded-3xl border border-[#5B21B6]/20 bg-[var(--surface-lilac)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center rounded-full bg-white px-3 py-1 text-xs font-bold text-[var(--brand-plum)]">
                  {isOnHold
                    ? en.children.onHoldBadge
                    : en.children.proposalBadge}
                </span>
                <span className="text-xs font-semibold text-[var(--brand-plum)]">
                  {en.children.bornOnLabel}: {proposal.birthDate}
                </span>
              </div>

              {isOnHold ? (
                <p className="mt-3 text-sm leading-relaxed text-[var(--brand-plum)]">
                  {en.children.onHoldNotice}
                </p>
              ) : (
                <>
                  <p className="mt-3 text-base font-bold text-[var(--brand-plum)]">
                    {proposal.provisionalName ?? en.children.unnamedChild}
                  </p>
                  <p className="mt-0.5 text-xs font-medium text-[var(--text-muted)]">
                    {en.birth.sexLabel}: {en.birth.sexOptions[proposal.sex]}
                  </p>

                  {!isConfirmOpen && !isRejectOpen ? (
                    <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
                      <button
                        type="button"
                        onClick={() => openConfirmForm(proposal)}
                        className="mh-btn-primary flex-1 text-xs"
                      >
                        {en.children.confirmSectionButton}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmingId(null);
                          setRejectingId(proposal.id);
                          setErrorMessage(null);
                        }}
                        className="inline-flex min-h-11 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-white px-4 py-2 text-xs font-semibold text-[var(--status-error-ink)] transition-colors hover:bg-[var(--status-error-bg)]"
                      >
                        {en.children.rejectTriggerButton}
                      </button>
                    </div>
                  ) : null}

                  {isConfirmOpen ? (
                    <form
                      onSubmit={(event) =>
                        handleConfirmSubmit(event, proposal.id)
                      }
                      noValidate
                      className="mt-4 space-y-3.5 rounded-2xl border border-[#230A49]/10 bg-white p-4"
                    >
                      <div>
                        <label
                          htmlFor={`prop-name-${proposal.id}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.children.new.nameLabel}
                        </label>
                        <input
                          id={`prop-name-${proposal.id}`}
                          type="text"
                          value={fullName}
                          onChange={(event) => setFullName(event.target.value)}
                          placeholder={en.children.new.namePlaceholder}
                          className="mh-input mt-1"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor={`prop-sex-${proposal.id}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.children.new.sexLabel}
                        </label>
                        <select
                          id={`prop-sex-${proposal.id}`}
                          value={sex}
                          onChange={(event) =>
                            setSex(
                              event.target.value as
                                | "FEMALE"
                                | "MALE"
                                | "UNSPECIFIED",
                            )
                          }
                          className="mh-input mt-1"
                        >
                          <option value="FEMALE">
                            {en.birth.sexOptions.FEMALE}
                          </option>
                          <option value="MALE">
                            {en.birth.sexOptions.MALE}
                          </option>
                          <option value="UNSPECIFIED">
                            {en.birth.sexOptions.UNSPECIFIED}
                          </option>
                        </select>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`prop-weight-${proposal.id}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.children.new.birthWeightLabel}
                          </label>
                          <input
                            id={`prop-weight-${proposal.id}`}
                            type="number"
                            inputMode="numeric"
                            min={200}
                            max={8000}
                            step={1}
                            value={birthWeightG}
                            onChange={(event) =>
                              setBirthWeightG(event.target.value)
                            }
                            placeholder={en.children.new.birthWeightPlaceholder}
                            aria-invalid={Boolean(
                              fieldErrors.birthWeightG?.length,
                            )}
                            className="mh-input mt-1"
                          />
                          {fieldErrors.birthWeightG?.length ? (
                            <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                              {fieldErrors.birthWeightG[0]}
                            </p>
                          ) : null}
                        </div>

                        <div>
                          <label
                            htmlFor={`prop-length-${proposal.id}`}
                            className="block text-xs font-semibold text-[var(--brand-plum)]"
                          >
                            {en.children.new.birthLengthLabel}
                          </label>
                          <input
                            id={`prop-length-${proposal.id}`}
                            type="number"
                            inputMode="decimal"
                            min={20}
                            max={80}
                            step="0.1"
                            value={birthLengthCm}
                            onChange={(event) =>
                              setBirthLengthCm(event.target.value)
                            }
                            placeholder={en.children.new.birthLengthPlaceholder}
                            aria-invalid={Boolean(
                              fieldErrors.birthLengthCm?.length,
                            )}
                            className="mh-input mt-1"
                          />
                          {fieldErrors.birthLengthCm?.length ? (
                            <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                              {fieldErrors.birthLengthCm[0]}
                            </p>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                        <button
                          type="submit"
                          disabled={submitting}
                          className="mh-btn-primary flex-1 text-xs"
                        >
                          {submitting
                            ? en.children.confirmingButton
                            : en.children.confirmSubmitButton}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setConfirmingId(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--surface-lilac)] px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                        >
                          {en.children.cancelButton}
                        </button>
                      </div>
                    </form>
                  ) : null}

                  {isRejectOpen ? (
                    <div className="mt-4 rounded-2xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] p-4">
                      <h3 className="text-sm font-bold text-[var(--status-error-ink)]">
                        {en.children.rejectConfirmHeading}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--status-error-ink)]">
                        {en.children.rejectConfirmBody}
                      </p>
                      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => handleRejectConfirm(proposal.id)}
                          className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-[#991B1B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#7F1D1D] disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {submitting
                            ? en.children.rejectingButton
                            : en.children.rejectConfirmButton}
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => setRejectingId(null)}
                          className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
                        >
                          {en.children.cancelButton}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
