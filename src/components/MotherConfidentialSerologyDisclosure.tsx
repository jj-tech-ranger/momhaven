"use client";

import { Eye, EyeOff, Lock } from "lucide-react";
import { useState } from "react";
import {
  ClinicCorrectionRequestControl,
  ProvenancePills,
} from "@/components/ClinicalProvenanceControls";
import { en } from "@/lib/i18n";
import {
  EID_RESULT_LABELS,
  EID_RISK_CATEGORY_LABELS,
  EID_TEST_MILESTONE_LABELS,
  SEROLOGY_RESULT_LABELS,
  SEROLOGY_TIMEPOINT_LABELS,
  type SerializedExposedInfantEid,
  type SerializedSerologyFollowup,
  VIRAL_LOAD_STAGE_LABELS,
} from "@/lib/phase3-handbook";

interface PregnancySerologyApiResponse {
  data?: {
    serologyFollowups: SerializedSerologyFollowup[];
  };
  error?: { message?: string };
}

interface ChildEidApiResponse {
  data?: {
    exposedInfantEids: SerializedExposedInfantEid[];
  };
  error?: { message?: string };
}

interface MotherConfidentialSerologyDisclosureProps {
  mode: "pregnancy" | "child";
  targetId: string;
  onNotice?: (message: string) => void;
}

export function MotherConfidentialSerologyDisclosure({
  mode,
  targetId,
  onNotice,
}: MotherConfidentialSerologyDisclosureProps) {
  const copy = en.motherSensitive;
  const serologyCopy = en.clinicClinical.sensitivePregnancy;
  const eidCopy = en.clinicClinical.sensitiveChild;
  const nr = en.clinicClinical.notRecorded;

  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [serologyItems, setSerologyItems] = useState<
    SerializedSerologyFollowup[]
  >([]);
  const [eidItems, setEidItems] = useState<SerializedExposedInfantEid[]>([]);

  async function handleReveal() {
    if (loading) return;
    setLoading(true);
    setErrorMessage(null);

    try {
      if (mode === "pregnancy") {
        // Fetches ONLY serology/HIV follow-up records — never IPV assessments
        const response = await fetch(`/api/pregnancies/${targetId}/serology`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = (await response
          .json()
          .catch(() => null)) as PregnancySerologyApiResponse | null;
        if (!response.ok || !payload?.data) {
          setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
          return;
        }
        setSerologyItems(payload.data.serologyFollowups);
        setRevealed(true);
      } else {
        const response = await fetch(`/api/children/${targetId}/eid`, {
          method: "GET",
          cache: "no-store",
        });
        const payload = (await response
          .json()
          .catch(() => null)) as ChildEidApiResponse | null;
        if (!response.ok || !payload?.data) {
          setErrorMessage(payload?.error?.message ?? en.common.unexpectedError);
          return;
        }
        setEidItems(payload.data.exposedInfantEids);
        setRevealed(true);
      }
    } catch {
      setErrorMessage(en.common.networkError);
    } finally {
      setLoading(false);
    }
  }

  function handleHide() {
    setRevealed(false);
    setSerologyItems([]);
    setEidItems([]);
    setErrorMessage(null);
  }

  const currentSerology = serologyItems.filter((item) => item.isCurrent);
  const currentEids = eidItems.filter((item) => item.isCurrent);

  return (
    <section className="mh-card border border-[#5B21B6]/20 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Lock
              className="h-4 w-4 text-[var(--brand-purple)]"
              aria-hidden="true"
            />
            <h2 className="text-lg font-bold text-[var(--brand-plum)]">
              {mode === "pregnancy" ? copy.pregnancyHeading : copy.childHeading}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
            {mode === "pregnancy"
              ? copy.pregnancyShieldBody
              : copy.childShieldBody}
          </p>
        </div>

        {!revealed ? (
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleReveal()}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--brand-purple)] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[var(--brand-royal)] disabled:opacity-60"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {loading
                ? copy.loadingButton
                : mode === "pregnancy"
                  ? copy.pregnancyShowButton
                  : copy.childShowButton}
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleHide}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#230A49]/20 bg-white px-4 py-1.5 text-xs font-semibold text-[var(--brand-plum)] hover:bg-[var(--surface-lilac)]"
          >
            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{copy.hideButton}</span>
          </button>
        )}
      </div>

      {errorMessage ? (
        <p
          role="alert"
          className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          {errorMessage}
        </p>
      ) : null}

      {revealed ? (
        <div className="mt-4 space-y-3.5">
          <p className="rounded-xl bg-[var(--surface-lilac)] px-3.5 py-2 text-xs text-[var(--brand-plum)]">
            {copy.privacyReminder}
          </p>

          {mode === "pregnancy" ? (
            currentSerology.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">
                {copy.pregnancyEmpty}
              </p>
            ) : (
              <div className="space-y-3">
                {currentSerology.map((item) => (
                  <article
                    key={item.entryId}
                    className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                        {SEROLOGY_TIMEPOINT_LABELS[item.timepoint]}
                      </h3>
                      <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                        {item.testDate}
                      </span>
                    </div>

                    <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {serologyCopy.hivResultLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.hivResult
                            ? SEROLOGY_RESULT_LABELS[item.hivResult]
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {serologyCopy.syphilisResultLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.syphilisResult
                            ? SEROLOGY_RESULT_LABELS[item.syphilisResult]
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {serologyCopy.hepatitisBResultLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.hepatitisBResult
                            ? SEROLOGY_RESULT_LABELS[item.hepatitisBResult]
                            : nr}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-[var(--text-muted)]">
                          {serologyCopy.artRegimenLabel}
                        </dt>
                        <dd className="font-semibold text-[var(--text-charcoal)]">
                          {item.artRegimen ?? nr}
                        </dd>
                      </div>
                      {item.viralLoadStage || item.viralLoadResult ? (
                        <>
                          <div>
                            <dt className="text-[var(--text-muted)]">
                              {serologyCopy.viralLoadStageLabel}
                            </dt>
                            <dd className="font-semibold text-[var(--text-charcoal)]">
                              {item.viralLoadStage
                                ? VIRAL_LOAD_STAGE_LABELS[item.viralLoadStage]
                                : nr}
                            </dd>
                          </div>
                          <div>
                            <dt className="text-[var(--text-muted)]">
                              {serologyCopy.viralLoadResultLabel}
                            </dt>
                            <dd className="font-semibold text-[var(--text-charcoal)]">
                              {item.viralLoadResult ?? nr}
                            </dd>
                          </div>
                        </>
                      ) : null}
                    </dl>

                    {item.notes ? (
                      <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                        <strong className="text-[var(--brand-plum)]">
                          {serologyCopy.notesLabel}:
                        </strong>{" "}
                        {item.notes}
                      </p>
                    ) : null}

                    <div className="mt-3">
                      <ProvenancePills
                        origin={item.origin}
                        authorName={item.authorName}
                        clinicName={item.clinicName}
                        verificationStatus={item.verificationStatus}
                      />
                    </div>

                    <ClinicCorrectionRequestControl
                      entryId={item.entryId}
                      onSubmitted={(msg) => onNotice?.(msg)}
                    />
                  </article>
                ))}
              </div>
            )
          ) : currentEids.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">
              {copy.childEmpty}
            </p>
          ) : (
            <div className="space-y-3">
              {currentEids.map((item) => (
                <article
                  key={item.entryId}
                  className="rounded-2xl border border-[#230A49]/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-[var(--brand-plum)]">
                        {EID_TEST_MILESTONE_LABELS[item.testMilestone]}
                      </h3>
                      <span className="rounded-full bg-[var(--surface-lavender)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--brand-plum)]">
                        {EID_RESULT_LABELS[item.result]}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[var(--text-charcoal)]">
                      {item.sampleDate}
                    </span>
                  </div>

                  <dl className="mt-2.5 grid grid-cols-2 gap-2.5 rounded-xl bg-[var(--surface-lilac)]/50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {eidCopy.riskCategoryLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.riskCategory
                          ? EID_RISK_CATEGORY_LABELS[item.riskCategory]
                          : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {eidCopy.arvProphylaxisLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.arvProphylaxisRegimen ?? nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {eidCopy.ctxStartedLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.ctxProphylaxisStarted === true
                          ? en.clinicClinical.yesOption
                          : item.ctxProphylaxisStarted === false
                            ? en.clinicClinical.noOption
                            : nr}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--text-muted)]">
                        {eidCopy.hepBBirthDoseLabel}
                      </dt>
                      <dd className="font-semibold text-[var(--text-charcoal)]">
                        {item.hepBBirthDoseGiven === true
                          ? en.clinicClinical.yesOption
                          : item.hepBBirthDoseGiven === false
                            ? en.clinicClinical.noOption
                            : nr}
                      </dd>
                    </div>
                  </dl>

                  {item.notes ? (
                    <p className="mt-2 text-xs text-[var(--text-charcoal)]">
                      <strong className="text-[var(--brand-plum)]">
                        {eidCopy.notesLabel}:
                      </strong>{" "}
                      {item.notes}
                    </p>
                  ) : null}

                  <div className="mt-3">
                    <ProvenancePills
                      origin={item.origin}
                      authorName={item.authorName}
                      clinicName={item.clinicName}
                      verificationStatus={item.verificationStatus}
                    />
                  </div>

                  <ClinicCorrectionRequestControl
                    entryId={item.entryId}
                    onSubmitted={(msg) => onNotice?.(msg)}
                  />
                </article>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </section>
  );
}
