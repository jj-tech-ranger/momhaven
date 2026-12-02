"use client";

import {
  computePhq2Score,
  createEmptyDangerSignsMap,
  DANGER_SIGN_CODES,
  DANGER_SIGN_LABELS,
  DANGER_SIGN_STATES,
  type DangerSignCode,
  type DangerSignsMap,
  type DangerSignState,
  PHQ2_SCORE_VALUES,
  URINALYSIS_FINDING_CODES,
  URINALYSIS_FINDING_LABELS,
  type UrinalysisFindingCode,
} from "@/lib/anc-handbook";
import { en } from "@/lib/i18n";

export interface ExpandedAncDraft {
  pallorPresent: string;
  urinalysisDone: string;
  urinalysisFindings: UrinalysisFindingCode[];
  opocusDone: string;
  phq2Q1: string;
  phq2Q2: string;
  dangerSigns: DangerSignsMap;
  dangerSignsTouched: boolean;
  dangerSignsAction: string;
  clinicalNotes: string;
  referralNotes: string;
}

export function createEmptyExpandedAncDraft(): ExpandedAncDraft {
  return {
    pallorPresent: "",
    urinalysisDone: "",
    urinalysisFindings: [],
    opocusDone: "",
    phq2Q1: "",
    phq2Q2: "",
    dangerSigns: createEmptyDangerSignsMap(),
    dangerSignsTouched: false,
    dangerSignsAction: "",
    clinicalNotes: "",
    referralNotes: "",
  };
}

export function expandedAncDraftFromEntry(entry: {
  pallorPresent: boolean | null;
  urinalysisDone: boolean | null;
  urinalysisFindings: UrinalysisFindingCode[] | null;
  opocusDone: boolean | null;
  phq2Q1: number | null;
  phq2Q2: number | null;
  dangerSigns: DangerSignsMap | null;
  dangerSignsAction: string | null;
  clinicalNotes: string | null;
  referralNotes: string | null;
}): ExpandedAncDraft {
  return {
    pallorPresent:
      entry.pallorPresent === true
        ? "true"
        : entry.pallorPresent === false
          ? "false"
          : "",
    urinalysisDone:
      entry.urinalysisDone === true
        ? "true"
        : entry.urinalysisDone === false
          ? "false"
          : "",
    urinalysisFindings: entry.urinalysisFindings ?? [],
    opocusDone:
      entry.opocusDone === true
        ? "true"
        : entry.opocusDone === false
          ? "false"
          : "",
    phq2Q1: entry.phq2Q1 !== null ? String(entry.phq2Q1) : "",
    phq2Q2: entry.phq2Q2 !== null ? String(entry.phq2Q2) : "",
    dangerSigns: entry.dangerSigns
      ? { ...entry.dangerSigns }
      : createEmptyDangerSignsMap(),
    dangerSignsTouched: entry.dangerSigns !== null,
    dangerSignsAction: entry.dangerSignsAction ?? "",
    clinicalNotes: entry.clinicalNotes ?? "",
    referralNotes: entry.referralNotes ?? "",
  };
}

function parseBoolSelect(raw: string): boolean | null {
  if (raw === "true") return true;
  if (raw === "false") return false;
  return null;
}

function parsePhq2Select(raw: string): number | null {
  if (raw === "") return null;
  const n = Number.parseInt(raw, 10);
  return Number.isInteger(n) && n >= 0 && n <= 3 ? n : null;
}

export function serializeExpandedAncDraft(draft: ExpandedAncDraft) {
  const urinalysisDone = parseBoolSelect(draft.urinalysisDone);
  const hasAnyAssessedDangerSign =
    draft.dangerSignsTouched &&
    DANGER_SIGN_CODES.some((code) => draft.dangerSigns[code] !== "NOT_ASSESSED");

  return {
    pallorPresent: parseBoolSelect(draft.pallorPresent),
    urinalysisDone,
    urinalysisFindings:
      urinalysisDone === false || draft.urinalysisFindings.length === 0
        ? null
        : draft.urinalysisFindings,
    opocusDone: parseBoolSelect(draft.opocusDone),
    phq2Q1: parsePhq2Select(draft.phq2Q1),
    phq2Q2: parsePhq2Select(draft.phq2Q2),
    dangerSigns: hasAnyAssessedDangerSign ? draft.dangerSigns : null,
    dangerSignsAction:
      draft.dangerSignsAction.trim().length > 0
        ? draft.dangerSignsAction.trim()
        : null,
    clinicalNotes:
      draft.clinicalNotes.trim().length > 0 ? draft.clinicalNotes.trim() : null,
    referralNotes:
      draft.referralNotes.trim().length > 0 ? draft.referralNotes.trim() : null,
  };
}

interface ClinicAncExpandedFieldsProps {
  idPrefix: string;
  draft: ExpandedAncDraft;
  onChange: (next: ExpandedAncDraft) => void;
}

export function ClinicAncExpandedFields({
  idPrefix,
  draft,
  onChange,
}: ClinicAncExpandedFieldsProps) {
  const f = en.clinicClinical.ancFields;
  const subs = en.clinicClinical.ancSubsections;
  const phq2Q1Num = parsePhq2Select(draft.phq2Q1);
  const phq2Q2Num = parsePhq2Select(draft.phq2Q2);
  const phq2Result = computePhq2Score(phq2Q1Num, phq2Q2Num);

  function toggleUrinalysisFinding(code: UrinalysisFindingCode) {
    const exists = draft.urinalysisFindings.includes(code);
    const nextFindings = exists
      ? draft.urinalysisFindings.filter((item) => item !== code)
      : [...draft.urinalysisFindings, code];
    onChange({ ...draft, urinalysisFindings: nextFindings });
  }

  function setDangerSignState(code: DangerSignCode, state: DangerSignState) {
    onChange({
      ...draft,
      dangerSignsTouched: true,
      dangerSigns: {
        ...draft.dangerSigns,
        [code]: state,
      },
    });
  }

  return (
    <div className="space-y-4">
      {/* Pallor & Urinalysis */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white p-3.5">
        <p className="text-xs font-bold text-[var(--brand-plum)]">
          {subs.maternalObstetricExam} — {f.pallorPresent} &amp; {f.urinalysisDone}
        </p>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor={`${idPrefix}-pallor`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.pallorPresent}
            </label>
            <select
              id={`${idPrefix}-pallor`}
              value={draft.pallorPresent}
              onChange={(e) =>
                onChange({ ...draft, pallorPresent: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              <option value="true">{en.pregnancy.detail.measurements.pallorPresent}</option>
              <option value="false">{en.pregnancy.detail.measurements.pallorAbsent}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-urinalysis`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.urinalysisDone}
            </label>
            <select
              id={`${idPrefix}-urinalysis`}
              value={draft.urinalysisDone}
              onChange={(e) =>
                onChange({
                  ...draft,
                  urinalysisDone: e.target.value,
                  urinalysisFindings:
                    e.target.value === "false" ? [] : draft.urinalysisFindings,
                })
              }
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              <option value="true">{f.yesOption}</option>
              <option value="false">{f.noOption}</option>
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-opocus`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.opocusDone}
            </label>
            <select
              id={`${idPrefix}-opocus`}
              value={draft.opocusDone}
              onChange={(e) =>
                onChange({ ...draft, opocusDone: e.target.value })
              }
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              <option value="true">{f.yesOption}</option>
              <option value="false">{f.noOption}</option>
            </select>
          </div>
        </div>

        {draft.urinalysisDone !== "false" ? (
          <fieldset className="mt-3">
            <legend className="text-xs font-semibold text-[var(--brand-plum)]">
              {f.urinalysisFindings}
            </legend>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {URINALYSIS_FINDING_CODES.map((code) => {
                const checked = draft.urinalysisFindings.includes(code);
                return (
                  <label
                    key={code}
                    className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      checked
                        ? "border-[#5B21B6] bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                        : "border-[#230A49]/15 bg-white text-[var(--text-charcoal)] hover:bg-[var(--surface-lilac)]"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleUrinalysisFinding(code)}
                      className="h-3.5 w-3.5 accent-[#5B21B6]"
                    />
                    <span>{URINALYSIS_FINDING_LABELS[code]}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        ) : null}
      </div>

      {/* PHQ-2 Screener */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-bold text-[var(--brand-plum)]">
            {subs.screeningAndPocus} — {f.phq2Heading}
          </p>
          {phq2Result ? (
            <span className="inline-flex items-center rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-xs font-bold text-[var(--brand-plum)]">
              {f.phq2ScoreLabel}: {phq2Result.score} / 6
            </span>
          ) : null}
        </div>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-phq2-q1`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.phq2Q1}
            </label>
            <select
              id={`${idPrefix}-phq2-q1`}
              value={draft.phq2Q1}
              onChange={(e) => onChange({ ...draft, phq2Q1: e.target.value })}
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              {PHQ2_SCORE_VALUES.map((val) => (
                <option key={val} value={String(val)}>
                  {f.phq2Options[String(val) as "0" | "1" | "2" | "3"]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-phq2-q2`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.phq2Q2}
            </label>
            <select
              id={`${idPrefix}-phq2-q2`}
              value={draft.phq2Q2}
              onChange={(e) => onChange({ ...draft, phq2Q2: e.target.value })}
              className="mh-input mt-1"
            >
              <option value="">{f.unsetOption}</option>
              {PHQ2_SCORE_VALUES.map((val) => (
                <option key={val} value={String(val)}>
                  {f.phq2Options[String(val) as "0" | "1" | "2" | "3"]}
                </option>
              ))}
            </select>
          </div>
        </div>
        {phq2Result?.requiresPsychologistReferral ? (
          <p className="mt-2.5 rounded-xl border border-[#5B21B6]/25 bg-[var(--surface-lilac)] px-3 py-2 text-xs font-semibold text-[var(--brand-plum)]">
            {f.phq2ReferralPrompt}
          </p>
        ) : null}
      </div>

      {/* Danger Signs (10 MOH216 Page 14 signs) */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white p-3.5">
        <p className="text-xs font-bold text-[var(--brand-plum)]">
          {subs.dangerSigns}
        </p>
        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
          {f.dangerSignsHint}
        </p>
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
          {DANGER_SIGN_CODES.map((code) => (
            <div
              key={code}
              className="flex items-center justify-between gap-2 rounded-xl border border-[#230A49]/10 bg-[var(--surface-lilac)]/40 px-3 py-2"
            >
              <label
                htmlFor={`${idPrefix}-ds-${code}`}
                className="text-xs font-medium text-[var(--brand-plum)]"
              >
                {DANGER_SIGN_LABELS[code]}
              </label>
              <select
                id={`${idPrefix}-ds-${code}`}
                value={draft.dangerSigns[code]}
                onChange={(e) =>
                  setDangerSignState(code, e.target.value as DangerSignState)
                }
                className="rounded-lg border border-[#230A49]/20 bg-white px-2 py-1 text-xs font-semibold text-[var(--brand-plum)]"
              >
                {DANGER_SIGN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {f.dangerSignStates[st]}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="mt-3">
          <label
            htmlFor={`${idPrefix}-ds-action`}
            className="block text-xs font-semibold text-[var(--brand-plum)]"
          >
            {f.dangerSignsAction}
          </label>
          <input
            id={`${idPrefix}-ds-action`}
            type="text"
            value={draft.dangerSignsAction}
            onChange={(e) =>
              onChange({ ...draft, dangerSignsAction: e.target.value })
            }
            className="mh-input mt-1"
          />
        </div>
      </div>

      {/* Clinical & Referral Notes */}
      <div className="rounded-xl border border-[#230A49]/10 bg-white p-3.5">
        <p className="text-xs font-bold text-[var(--brand-plum)]">
          {subs.clinicalAndReferralNotes}
        </p>
        <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${idPrefix}-clinical-notes`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.clinicalNotes}
            </label>
            <textarea
              id={`${idPrefix}-clinical-notes`}
              rows={2}
              value={draft.clinicalNotes}
              onChange={(e) =>
                onChange({ ...draft, clinicalNotes: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
          <div>
            <label
              htmlFor={`${idPrefix}-referral-notes`}
              className="block text-xs font-semibold text-[var(--brand-plum)]"
            >
              {f.referralNotes}
            </label>
            <textarea
              id={`${idPrefix}-referral-notes`}
              rows={2}
              value={draft.referralNotes}
              onChange={(e) =>
                onChange({ ...draft, referralNotes: e.target.value })
              }
              className="mh-input mt-1"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
