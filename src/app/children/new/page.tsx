"use client";

import { AlertCircle, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { MotherShell } from "@/components/MotherShell";
import { en } from "@/lib/i18n";

interface DuplicateMatch {
  kind: "CHILD_PROFILE" | "PROPOSAL";
  id: string;
  fullName: string | null;
  sex: "FEMALE" | "MALE" | "UNSPECIFIED";
  dateOfBirth: string;
  state: string;
}

interface CreateChildResponse {
  data?: {
    created?: boolean;
    resolution?: string;
    childProfile?: { id: string };
    matches?: DuplicateMatch[];
  };
  error?: {
    code?: string;
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

export default function NewChildPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [sex, setSex] = useState<"FEMALE" | "MALE" | "UNSPECIFIED">("FEMALE");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [dateFirstSeen, setDateFirstSeen] = useState("");
  const [birthWeightG, setBirthWeightG] = useState("");
  const [birthLengthCm, setBirthLengthCm] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Explicit duplicate-resolution state
  const [duplicateMatches, setDuplicateMatches] = useState<DuplicateMatch[]>(
    [],
  );
  const [duplicateChoice, setDuplicateChoice] = useState<
    "SAME_CHILD" | "DIFFERENT_CHILD" | ""
  >("");
  const [duplicateReason, setDuplicateReason] = useState("");

  function buildPayload(includeResolution: boolean) {
    const parsedWeight =
      birthWeightG.trim().length > 0 ? Number(birthWeightG.trim()) : null;
    const parsedLength =
      birthLengthCm.trim().length > 0 ? Number(birthLengthCm.trim()) : null;

    const firstChildMatch = duplicateMatches.find(
      (match) => match.kind === "CHILD_PROFILE",
    );
    const firstProposalMatch = duplicateMatches.find(
      (match) => match.kind === "PROPOSAL",
    );

    return {
      fullName: fullName.trim().length > 0 ? fullName.trim() : null,
      sex,
      dateOfBirth: dateOfBirth.trim(),
      dateFirstSeen:
        dateFirstSeen.trim().length > 0 ? dateFirstSeen.trim() : null,
      birthWeightG:
        parsedWeight !== null && Number.isFinite(parsedWeight)
          ? parsedWeight
          : null,
      birthLengthCm:
        parsedLength !== null && Number.isFinite(parsedLength)
          ? parsedLength
          : null,
      ...(includeResolution && duplicateChoice
        ? {
            duplicateResolution: {
              choice: duplicateChoice,
              reason: duplicateReason.trim(),
              matchedChildId: firstChildMatch?.id ?? null,
              matchedProposalId: firstProposalMatch?.id ?? null,
            },
          }
        : {}),
    };
  }

  async function submitChildRequest(includeResolution: boolean) {
    setSaving(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/children", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildPayload(includeResolution)),
      });

      const payload = (await response
        .json()
        .catch(() => null)) as CreateChildResponse | null;

      if (response.status === 409 && payload?.error?.code === "POSSIBLE_DUPLICATE_CHILD") {
        setDuplicateMatches(payload.data?.matches ?? []);
        setDuplicateChoice("");
        setDuplicateReason("");
        return;
      }

      if (response.ok) {
        if (payload?.data?.created === false) {
          router.push("/children");
        } else if (payload?.data?.childProfile?.id) {
          router.push(`/children/${payload.data.childProfile.id}`);
        } else {
          router.push("/children");
        }
        router.refresh();
        return;
      }

      setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
      setFieldErrors(payload?.error?.fieldErrors ?? {});
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setSaving(false);
    }
  }

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    await submitChildRequest(false);
  }

  async function handleDuplicateSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }
    if (!duplicateChoice) {
      setErrorMessage(en.children.new.choiceRequired);
      return;
    }
    if (duplicateReason.trim().length === 0) {
      setErrorMessage(en.children.new.reasonRequired);
      return;
    }
    await submitChildRequest(true);
  }

  return (
    <MotherShell activeTab="journey">
      <div className="space-y-5">
        <Link
          href="/children"
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{en.children.new.backToChildren}</span>
        </Link>

        <section className="mh-card p-6">
          <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
            {en.children.new.title}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
            {en.children.new.subtitle}
          </p>

          <div className="mt-4 rounded-2xl bg-[var(--surface-lilac)] px-4 py-3 text-xs font-semibold text-[var(--brand-plum)]">
            {en.children.new.ageRuleNote}
          </div>

          <div aria-live="polite" className="mt-4">
            {errorMessage ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm font-medium text-[var(--status-error-ink)]"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{errorMessage}</span>
              </div>
            ) : null}
          </div>

          {/* Highlighted Duplicate Review Card */}
          {duplicateMatches.length > 0 ? (
            <form
              onSubmit={handleDuplicateSubmit}
              noValidate
              className="mt-5 space-y-4 rounded-2xl border-2 border-[#5B21B6]/35 bg-[var(--surface-lilac)] p-5"
            >
              <div>
                <h2 className="text-base font-bold text-[var(--brand-plum)]">
                  {en.children.new.duplicateHeading}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[var(--brand-plum)]">
                  {en.children.new.duplicateBody}
                </p>
              </div>

              <ul className="space-y-2.5">
                {duplicateMatches.map((match) => (
                  <li
                    key={`${match.kind}-${match.id}`}
                    className="rounded-xl border border-[#230A49]/10 bg-white p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[var(--brand-plum)]">
                        {match.fullName ?? en.children.unnamedChild}
                      </span>
                      <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 font-semibold text-[var(--brand-plum)]">
                        {match.kind === "CHILD_PROFILE"
                          ? en.children.new.matchKindProfile
                          : en.children.new.matchKindProposal}
                      </span>
                    </div>
                    <p className="mt-1 text-[var(--text-muted)]">
                      {en.children.bornOnLabel}: {match.dateOfBirth} ·{" "}
                      {en.birth.sexOptions[match.sex]}
                    </p>
                  </li>
                ))}
              </ul>

              <fieldset className="space-y-2">
                <legend className="text-xs font-bold text-[var(--brand-plum)]">
                  {en.children.new.choiceLabel}
                </legend>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#230A49]/15 bg-white p-3 text-xs font-semibold text-[var(--brand-plum)]">
                  <input
                    type="radio"
                    name="duplicateChoice"
                    value="SAME_CHILD"
                    checked={duplicateChoice === "SAME_CHILD"}
                    onChange={() => setDuplicateChoice("SAME_CHILD")}
                    className="mt-0.5 h-4 w-4 accent-[#5B21B6]"
                  />
                  <span>{en.children.new.choiceSame}</span>
                </label>
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#230A49]/15 bg-white p-3 text-xs font-semibold text-[var(--brand-plum)]">
                  <input
                    type="radio"
                    name="duplicateChoice"
                    value="DIFFERENT_CHILD"
                    checked={duplicateChoice === "DIFFERENT_CHILD"}
                    onChange={() => setDuplicateChoice("DIFFERENT_CHILD")}
                    className="mt-0.5 h-4 w-4 accent-[#5B21B6]"
                  />
                  <span>{en.children.new.choiceDifferent}</span>
                </label>
              </fieldset>

              <div>
                <label
                  htmlFor="duplicate-reason"
                  className="block text-xs font-semibold text-[var(--brand-plum)]"
                >
                  {en.children.new.reasonLabel}
                </label>
                <input
                  id="duplicate-reason"
                  type="text"
                  required
                  value={duplicateReason}
                  onChange={(event) => setDuplicateReason(event.target.value)}
                  placeholder={en.children.new.reasonPlaceholder}
                  className="mh-input mt-1"
                />
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="submit"
                  disabled={saving}
                  className="mh-btn-primary flex-1 text-sm"
                >
                  {saving
                    ? en.children.new.continuingButton
                    : en.children.new.continueButton}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setDuplicateMatches([]);
                    setDuplicateChoice("");
                    setDuplicateReason("");
                    setErrorMessage(null);
                  }}
                  className="inline-flex min-h-11 items-center justify-center rounded-full bg-white px-5 py-2 text-sm font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lavender)]"
                >
                  {en.children.new.cancelButton}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleFormSubmit}
              noValidate
              className="mt-5 space-y-4"
            >
              <div>
                <label
                  htmlFor="child-name"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.children.new.nameLabel}
                </label>
                <input
                  id="child-name"
                  type="text"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder={en.children.new.namePlaceholder}
                  aria-invalid={Boolean(fieldErrors.fullName?.length)}
                  className="mh-input mt-1.5"
                />
                {fieldErrors.fullName?.length ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                    {fieldErrors.fullName[0]}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="child-sex"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.children.new.sexLabel}
                  </label>
                  <select
                    id="child-sex"
                    value={sex}
                    onChange={(event) =>
                      setSex(
                        event.target.value as
                          | "FEMALE"
                          | "MALE"
                          | "UNSPECIFIED",
                      )
                    }
                    className="mh-input mt-1.5"
                  >
                    <option value="FEMALE">{en.birth.sexOptions.FEMALE}</option>
                    <option value="MALE">{en.birth.sexOptions.MALE}</option>
                    <option value="UNSPECIFIED">
                      {en.birth.sexOptions.UNSPECIFIED}
                    </option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="child-dob"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.children.new.dobLabel}
                  </label>
                  <input
                    id="child-dob"
                    type="date"
                    required
                    value={dateOfBirth}
                    onChange={(event) => setDateOfBirth(event.target.value)}
                    aria-invalid={Boolean(fieldErrors.dateOfBirth?.length)}
                    className="mh-input mt-1.5"
                  />
                  {fieldErrors.dateOfBirth?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {fieldErrors.dateOfBirth[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div>
                <label
                  htmlFor="child-first-seen"
                  className="block text-sm font-semibold text-[var(--brand-plum)]"
                >
                  {en.children.new.dateFirstSeenLabel}
                </label>
                <input
                  id="child-first-seen"
                  type="date"
                  value={dateFirstSeen}
                  onChange={(event) => setDateFirstSeen(event.target.value)}
                  aria-invalid={Boolean(fieldErrors.dateFirstSeen?.length)}
                  className="mh-input mt-1.5"
                />
                {fieldErrors.dateFirstSeen?.length ? (
                  <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                    {fieldErrors.dateFirstSeen[0]}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="child-birth-weight"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.children.new.birthWeightLabel}
                  </label>
                  <input
                    id="child-birth-weight"
                    type="number"
                    inputMode="numeric"
                    min={200}
                    max={8000}
                    step={1}
                    value={birthWeightG}
                    onChange={(event) => setBirthWeightG(event.target.value)}
                    placeholder={en.children.new.birthWeightPlaceholder}
                    aria-invalid={Boolean(fieldErrors.birthWeightG?.length)}
                    className="mh-input mt-1.5"
                  />
                  {fieldErrors.birthWeightG?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {fieldErrors.birthWeightG[0]}
                    </p>
                  ) : null}
                </div>

                <div>
                  <label
                    htmlFor="child-birth-length"
                    className="block text-sm font-semibold text-[var(--brand-plum)]"
                  >
                    {en.children.new.birthLengthLabel}
                  </label>
                  <input
                    id="child-birth-length"
                    type="number"
                    inputMode="decimal"
                    min={20}
                    max={80}
                    step="0.1"
                    value={birthLengthCm}
                    onChange={(event) => setBirthLengthCm(event.target.value)}
                    placeholder={en.children.new.birthLengthPlaceholder}
                    aria-invalid={Boolean(fieldErrors.birthLengthCm?.length)}
                    className="mh-input mt-1.5"
                  />
                  {fieldErrors.birthLengthCm?.length ? (
                    <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                      {fieldErrors.birthLengthCm[0]}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                <button
                  type="submit"
                  disabled={saving}
                  className="mh-btn-primary flex-1 text-sm"
                >
                  {saving
                    ? en.children.new.submittingButton
                    : en.children.new.submitButton}
                </button>
                <Link href="/children" className="mh-btn-secondary text-sm">
                  {en.children.new.cancelButton}
                </Link>
              </div>
            </form>
          )}
        </section>
      </div>
    </MotherShell>
  );
}
