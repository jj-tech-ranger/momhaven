"use client";

import { AlertCircle, ArrowLeft, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, useState } from "react";
import { en } from "@/lib/i18n";

interface BirthReportFormClientProps {
  pregnancyId: string;
}

type ModeChoice =
  | "Vaginal delivery"
  | "Caesarean section"
  | "Assisted delivery"
  | "Other";

interface NewbornDraft {
  key: number;
  birthDate: string;
  birthTime: string;
  modeChoice: ModeChoice;
  otherMode: string;
  outcome: "LIVE_BIRTH" | "STILLBIRTH";
  provisionalName: string;
  sex: "FEMALE" | "MALE" | "UNSPECIFIED";
}

interface ApiResponseShape {
  data?: {
    proposals?: Array<{ id: string; state: string }>;
  };
  error?: {
    message?: string;
    fieldErrors?: Record<string, string[]>;
  };
}

const MODE_OPTIONS: ReadonlyArray<{ value: ModeChoice; label: string }> = [
  { value: "Vaginal delivery", label: en.birth.modeOptions.vaginal },
  { value: "Caesarean section", label: en.birth.modeOptions.caesarean },
  { value: "Assisted delivery", label: en.birth.modeOptions.assisted },
  { value: "Other", label: en.birth.modeOptions.other },
];

function createNewbornDraft(key: number): NewbornDraft {
  return {
    key,
    birthDate: "",
    birthTime: "",
    modeChoice: "Vaginal delivery",
    otherMode: "",
    outcome: "LIVE_BIRTH",
    provisionalName: "",
    sex: "UNSPECIFIED",
  };
}

export function BirthReportFormClient({
  pregnancyId,
}: BirthReportFormClientProps) {
  const router = useRouter();
  const [placeOfBirth, setPlaceOfBirth] = useState("");
  const [nextKey, setNextKey] = useState(2);
  const [newborns, setNewborns] = useState<NewbornDraft[]>([
    createNewbornDraft(1),
  ]);
  const [saving, setSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  function updateNewborn<K extends keyof NewbornDraft>(
    key: number,
    field: K,
    value: NewbornDraft[K],
  ) {
    setNewborns((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, [field]: value } : item,
      ),
    );
  }

  function addNewborn() {
    if (newborns.length >= 6) {
      return;
    }
    setNewborns((prev) => [...prev, createNewbornDraft(nextKey)]);
    setNextKey((k) => k + 1);
  }

  function removeNewborn(key: number) {
    if (newborns.length <= 1) {
      return;
    }
    setNewborns((prev) => prev.filter((item) => item.key !== key));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) {
      return;
    }

    setSaving(true);
    setErrorMessage(null);
    setFieldErrors({});

    try {
      const payloadNewborns = newborns.map((item) => {
        const resolvedMode =
          item.modeChoice === "Other" ? item.otherMode.trim() : item.modeChoice;
        return {
          birthDate: item.birthDate.trim(),
          birthTime:
            item.birthTime.trim().length > 0 ? item.birthTime.trim() : null,
          modeOfBirth: resolvedMode,
          outcome: item.outcome,
          provisionalName:
            item.provisionalName.trim().length > 0
              ? item.provisionalName.trim()
              : null,
          sex: item.sex,
        };
      });

      const response = await fetch(
        `/api/pregnancies/${pregnancyId}/birth-reports`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            placeOfBirth: placeOfBirth.trim(),
            newborns: payloadNewborns,
          }),
        },
      );

      const payload = (await response
        .json()
        .catch(() => null)) as ApiResponseShape | null;

      if (response.ok) {
        const createdProposals = payload?.data?.proposals ?? [];
        if (createdProposals.length > 0) {
          router.push("/children");
        } else {
          router.push(`/pregnancies/${pregnancyId}`);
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

  return (
    <div className="space-y-5">
      <Link
        href={`/pregnancies/${pregnancyId}`}
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-2 text-sm font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lilac)]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>{en.birth.backToPregnancy}</span>
      </Link>

      <section className="mh-card p-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--brand-plum)]">
          {en.birth.pageTitle}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {en.birth.pageSubtitle}
        </p>

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          <div aria-live="polite">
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

          <div>
            <label
              htmlFor="birth-place"
              className="block text-sm font-semibold text-[var(--brand-plum)]"
            >
              {en.birth.placeOfBirthLabel}
            </label>
            <input
              id="birth-place"
              type="text"
              required
              value={placeOfBirth}
              onChange={(event) => setPlaceOfBirth(event.target.value)}
              placeholder={en.birth.placeOfBirthPlaceholder}
              aria-invalid={Boolean(fieldErrors.placeOfBirth?.length)}
              className="mh-input mt-1.5"
            />
            {fieldErrors.placeOfBirth?.length ? (
              <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                {fieldErrors.placeOfBirth[0]}
              </p>
            ) : null}
          </div>

          <div className="space-y-5">
            {newborns.map((draft, index) => {
              const birthDateErr =
                fieldErrors[`newborns.${index}.birthDate`]?.[0];
              const birthTimeErr =
                fieldErrors[`newborns.${index}.birthTime`]?.[0];
              const modeErr = fieldErrors[`newborns.${index}.modeOfBirth`]?.[0];

              return (
                <fieldset
                  key={draft.key}
                  className="space-y-4 rounded-2xl border border-[#230A49]/15 bg-[var(--surface-lilac)]/60 p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <legend className="text-sm font-bold text-[var(--brand-plum)]">
                      {en.birth.newbornHeadingPrefix} {index + 1}
                    </legend>
                    {newborns.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => removeNewborn(draft.key)}
                        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--status-error-ink)] hover:bg-[var(--status-error-bg)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{en.birth.removeNewbornButton}</span>
                      </button>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`newborn-date-${draft.key}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.birth.birthDateLabel}
                      </label>
                      <input
                        id={`newborn-date-${draft.key}`}
                        type="date"
                        required
                        value={draft.birthDate}
                        onChange={(event) =>
                          updateNewborn(
                            draft.key,
                            "birthDate",
                            event.target.value,
                          )
                        }
                        aria-invalid={Boolean(birthDateErr)}
                        className="mh-input mt-1"
                      />
                      {birthDateErr ? (
                        <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                          {birthDateErr}
                        </p>
                      ) : null}
                    </div>

                    <div>
                      <label
                        htmlFor={`newborn-time-${draft.key}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.birth.birthTimeLabel}
                      </label>
                      <input
                        id={`newborn-time-${draft.key}`}
                        type="time"
                        value={draft.birthTime}
                        onChange={(event) =>
                          updateNewborn(
                            draft.key,
                            "birthTime",
                            event.target.value,
                          )
                        }
                        aria-invalid={Boolean(birthTimeErr)}
                        className="mh-input mt-1"
                      />
                      {birthTimeErr ? (
                        <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                          {birthTimeErr}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`newborn-mode-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.modeOfBirthLabel}
                    </label>
                    <select
                      id={`newborn-mode-${draft.key}`}
                      value={draft.modeChoice}
                      onChange={(event) =>
                        updateNewborn(
                          draft.key,
                          "modeChoice",
                          event.target.value as ModeChoice,
                        )
                      }
                      aria-invalid={Boolean(modeErr)}
                      className="mh-input mt-1"
                    >
                      {MODE_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    {draft.modeChoice === "Other" ? (
                      <div className="mt-2">
                        <label
                          htmlFor={`newborn-other-mode-${draft.key}`}
                          className="block text-xs font-semibold text-[var(--brand-plum)]"
                        >
                          {en.birth.otherModeLabel}
                        </label>
                        <input
                          id={`newborn-other-mode-${draft.key}`}
                          type="text"
                          required
                          value={draft.otherMode}
                          onChange={(event) =>
                            updateNewborn(
                              draft.key,
                              "otherMode",
                              event.target.value,
                            )
                          }
                          placeholder={en.birth.otherModePlaceholder}
                          className="mh-input mt-1"
                        />
                      </div>
                    ) : null}
                    {modeErr ? (
                      <p className="mt-1 text-xs font-semibold text-[var(--status-error-ink)]">
                        {modeErr}
                      </p>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor={`newborn-outcome-${draft.key}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.birth.outcomeLabel}
                      </label>
                      <select
                        id={`newborn-outcome-${draft.key}`}
                        value={draft.outcome}
                        onChange={(event) =>
                          updateNewborn(
                            draft.key,
                            "outcome",
                            event.target.value as "LIVE_BIRTH" | "STILLBIRTH",
                          )
                        }
                        className="mh-input mt-1"
                      >
                        <option value="LIVE_BIRTH">
                          {en.birth.outcomes.LIVE_BIRTH}
                        </option>
                        <option value="STILLBIRTH">
                          {en.birth.outcomes.STILLBIRTH}
                        </option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor={`newborn-sex-${draft.key}`}
                        className="block text-xs font-semibold text-[var(--brand-plum)]"
                      >
                        {en.birth.sexLabel}
                      </label>
                      <select
                        id={`newborn-sex-${draft.key}`}
                        value={draft.sex}
                        onChange={(event) =>
                          updateNewborn(
                            draft.key,
                            "sex",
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
                        <option value="MALE">{en.birth.sexOptions.MALE}</option>
                        <option value="UNSPECIFIED">
                          {en.birth.sexOptions.UNSPECIFIED}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor={`newborn-name-${draft.key}`}
                      className="block text-xs font-semibold text-[var(--brand-plum)]"
                    >
                      {en.birth.provisionalNameLabel}
                    </label>
                    <input
                      id={`newborn-name-${draft.key}`}
                      type="text"
                      value={draft.provisionalName}
                      onChange={(event) =>
                        updateNewborn(
                          draft.key,
                          "provisionalName",
                          event.target.value,
                        )
                      }
                      placeholder={en.birth.provisionalNamePlaceholder}
                      className="mh-input mt-1"
                    />
                  </div>
                </fieldset>
              );
            })}
          </div>

          {newborns.length < 6 ? (
            <button
              type="button"
              onClick={addNewborn}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--surface-lilac)] px-4 py-2 text-xs font-semibold text-[var(--brand-plum)] transition-colors hover:bg-[var(--surface-lavender)]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{en.birth.addNewbornButton}</span>
            </button>
          ) : null}

          <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
            <button
              type="submit"
              disabled={saving}
              className="mh-btn-primary flex-1 text-sm"
            >
              {saving ? en.birth.submittingButton : en.birth.submitButton}
            </button>
            <Link
              href={`/pregnancies/${pregnancyId}`}
              className="mh-btn-secondary text-sm"
            >
              {en.birth.cancelButton}
            </Link>
          </div>
        </form>
      </section>
    </div>
  );
}
