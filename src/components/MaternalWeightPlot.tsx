"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { RecordOrigin } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { VerificationStatus } from "@/lib/pregnancy";

export interface MaternalWeightPlotPoint {
  id: string;
  entryId: string;
  label: string;
  measuredDate: string;
  gestationWeeks: number | null;
  weightKg: number;
  isCurrent?: boolean;
  predecessorEntryId?: string | null;
  correctionReason?: string | null;
  origin: RecordOrigin;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
}

interface MaternalWeightPlotProps {
  points: ReadonlyArray<MaternalWeightPlotPoint>;
}

const SVG_WIDTH = 460;
const SVG_HEIGHT = 230;
const PLOT_LEFT = 64;
const PLOT_RIGHT = 438;
const PLOT_TOP = 20;
const PLOT_BOTTOM = 166;
const MIN_GESTATION_WEEKS = 0;
const MAX_GESTATION_WEEKS = 42;
const X_TICKS = [0, 14, 28, 42] as const;

function formatAxisNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function formatOriginLabel(
  origin: RecordOrigin,
  clinicName: string | null,
): string {
  if (origin === "CLINIC_RECORDED") {
    return clinicName
      ? `${en.pregnancy.provenance.sourceClinic} (${clinicName})`
      : en.pregnancy.provenance.sourceClinic;
  }
  if (origin === "MOTHER_REPORTED") {
    return en.pregnancy.provenance.sourceMother;
  }
  return en.pregnancy.provenance.sourceSystem;
}

function formatVerificationLabel(status: VerificationStatus): string {
  if (status === "VERIFIED") {
    return en.pregnancy.provenance.verificationVerified;
  }
  if (status === "UNVERIFIED") {
    return en.pregnancy.provenance.verificationUnverified;
  }
  return en.pregnancy.provenance.verificationNotApplicable;
}

export function MaternalWeightPlot({ points }: MaternalWeightPlotProps) {
  const [showSuperseded, setShowSuperseded] = useState(false);

  const currentPoints = points.filter((pt) => pt.isCurrent !== false);
  const supersededPoints = points.filter((pt) => pt.isCurrent === false);

  const reasonByPredecessorId = new Map<string, string>();
  for (const pt of points) {
    if (pt.predecessorEntryId && pt.correctionReason) {
      reasonByPredecessorId.set(pt.predecessorEntryId, pt.correctionReason);
    }
  }

  const plottableCurrent = currentPoints
    .filter(
      (pt): pt is MaternalWeightPlotPoint & { gestationWeeks: number } =>
        pt.gestationWeeks !== null &&
        pt.gestationWeeks >= MIN_GESTATION_WEEKS &&
        pt.gestationWeeks <= MAX_GESTATION_WEEKS,
    )
    .sort((a, b) =>
      a.gestationWeeks !== b.gestationWeeks
        ? a.gestationWeeks - b.gestationWeeks
        : a.measuredDate.localeCompare(b.measuredDate),
    );

  const copy = en.clinicClinical.maternalWeightPlot;

  if (points.length === 0) {
    return (
      <section className="mh-card p-6">
        <h2 className="text-lg font-bold text-[var(--brand-plum)]">
          {copy.heading}
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          {copy.subtitle}
        </p>
        <p className="mt-3 text-sm text-[var(--text-muted)]">
          {copy.emptyBody}
        </p>
      </section>
    );
  }

  const plotWidth = PLOT_RIGHT - PLOT_LEFT;
  const plotHeight = PLOT_BOTTOM - PLOT_TOP;

  let minVal = plottableCurrent[0]?.weightKg ?? 50;
  let maxVal = plottableCurrent[0]?.weightKg ?? 70;
  for (const pt of plottableCurrent) {
    if (pt.weightKg < minVal) minVal = pt.weightKg;
    if (pt.weightKg > maxVal) maxVal = pt.weightKg;
  }

  const rawSpan = maxVal - minVal;
  const pad = rawSpan > 0 ? Math.max(2, rawSpan * 0.2) : 5;
  const minY = Math.max(0, Math.floor(minVal - pad));
  const maxY = Math.ceil(maxVal + pad);
  const ySpan = maxY - minY || 1;

  const plotted = plottableCurrent.map((pt) => {
    const x =
      PLOT_LEFT +
      ((pt.gestationWeeks - MIN_GESTATION_WEEKS) /
        (MAX_GESTATION_WEEKS - MIN_GESTATION_WEEKS)) *
        plotWidth;
    const y = PLOT_BOTTOM - ((pt.weightKg - minY) / ySpan) * plotHeight;
    return { ...pt, x, y };
  });

  const yTicks = [0, 1, 2, 3].map((step) => {
    const ratio = step / 3;
    const value = minY + ratio * ySpan;
    const y = PLOT_BOTTOM - ratio * plotHeight;
    return { value, y };
  });

  const polylinePoints = plotted
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  const visibleTableRows = showSuperseded
    ? [...currentPoints, ...supersededPoints]
    : currentPoints;

  return (
    <section className="mh-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold text-[var(--brand-plum)]">
          {copy.heading}
        </h2>
        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
          {copy.weightAxisLabel} · {copy.gestationAxisLabel}
        </span>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
        {copy.subtitle}
      </p>

      {plotted.length > 0 ? (
        <div className="mt-4 rounded-2xl border border-[#230A49]/10 bg-white p-4">
          <div className="overflow-x-auto">
            <svg
              viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
              role="img"
              aria-label={copy.chartAria}
              className="h-auto w-full min-w-[300px]"
            >
              {/* Horizontal gridlines & Y-axis labels */}
              {yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1={PLOT_LEFT}
                    y1={tick.y}
                    x2={PLOT_RIGHT}
                    y2={tick.y}
                    stroke="#EAE0F7"
                    strokeWidth="1"
                  />
                  <text
                    x={PLOT_LEFT - 8}
                    y={tick.y + 4}
                    textAnchor="end"
                    fontSize="9.5"
                    fill="#4A3F63"
                  >
                    {`${formatAxisNumber(tick.value)} kg`}
                  </text>
                </g>
              ))}

              {/* Vertical gridlines for gestational age ticks */}
              {X_TICKS.map((wk) => {
                const x =
                  PLOT_LEFT +
                  ((wk - MIN_GESTATION_WEEKS) /
                    (MAX_GESTATION_WEEKS - MIN_GESTATION_WEEKS)) *
                    plotWidth;
                return (
                  <g key={wk}>
                    <line
                      x1={x}
                      y1={PLOT_TOP}
                      x2={x}
                      y2={PLOT_BOTTOM}
                      stroke="#F3ECFB"
                      strokeWidth="1"
                    />
                    <line
                      x1={x}
                      y1={PLOT_BOTTOM}
                      x2={x}
                      y2={PLOT_BOTTOM + 4}
                      stroke="#9A72C8"
                      strokeWidth="1"
                    />
                    <text
                      x={x}
                      y={PLOT_BOTTOM + 16}
                      textAnchor={
                        wk === 0 ? "start" : wk === 42 ? "end" : "middle"
                      }
                      fontSize="9.5"
                      fontWeight="600"
                      fill="#230A49"
                    >
                      {`${wk} ${copy.weekShort}`}
                    </text>
                  </g>
                );
              })}

              {/* Axes */}
              <line
                x1={PLOT_LEFT}
                y1={PLOT_TOP}
                x2={PLOT_LEFT}
                y2={PLOT_BOTTOM}
                stroke="#C7B6E3"
                strokeWidth="1.25"
              />
              <line
                x1={PLOT_LEFT}
                y1={PLOT_BOTTOM}
                x2={PLOT_RIGHT}
                y2={PLOT_BOTTOM}
                stroke="#C7B6E3"
                strokeWidth="1.25"
              />

              {/* Axis titles with explicit units */}
              <text
                x={(PLOT_LEFT + PLOT_RIGHT) / 2}
                y={PLOT_BOTTOM + 36}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#230A49"
              >
                {copy.gestationAxisLabel}
              </text>
              <text
                x="14"
                y={(PLOT_TOP + PLOT_BOTTOM) / 2}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#230A49"
                transform={`rotate(-90 14 ${(PLOT_TOP + PLOT_BOTTOM) / 2})`}
              >
                {copy.weightAxisLabel}
              </text>

              {/* Connecting line across current points only */}
              {plotted.length >= 2 ? (
                <polyline
                  fill="none"
                  stroke="#5B21B6"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={polylinePoints}
                />
              ) : null}

              {/* Data points */}
              {plotted.map((pt) => (
                <g key={pt.entryId}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r="4.5"
                    fill="#5B21B6"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  >
                    <title>
                      {`${pt.label} · ${pt.measuredDate} (${pt.gestationWeeks} ${copy.weekShort}): ${pt.weightKg.toFixed(1)} kg`}
                    </title>
                  </circle>
                </g>
              ))}
            </svg>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-2xl bg-[var(--surface-lilac)]/60 px-4 py-3 text-xs text-[var(--brand-plum)]">
          {copy.noGestationPlotNote}
        </p>
      )}

      {/* Accessible HTML data table with superseded toggle */}
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#230A49]/10 bg-white">
        {supersededPoints.length > 0 ? (
          <div className="flex items-center justify-end border-b border-[#230A49]/10 bg-[var(--surface-lilac)]/40 px-3 py-2">
            <button
              type="button"
              onClick={() => setShowSuperseded((prev) => !prev)}
              aria-expanded={showSuperseded}
              className="inline-flex min-h-8 items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[var(--brand-purple)] transition-colors hover:bg-[var(--surface-lavender)]"
            >
              {showSuperseded ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {showSuperseded
                  ? copy.hideSupersededButton
                  : `${copy.showSupersededButton} (${supersededPoints.length})`}
              </span>
            </button>
          </div>
        ) : null}

        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">{copy.tableCaption}</caption>
          <thead>
            <tr className="border-b border-[#230A49]/10 bg-[var(--surface-lilac)] text-[var(--brand-plum)]">
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colEntry}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colDate}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colGestation}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colWeight}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colSource}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colVerification}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {copy.colStatus}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#230A49]/10 text-[var(--text-charcoal)]">
            {visibleTableRows.map((pt) => {
              const isSuperseded = pt.isCurrent === false;
              const displayReason = isSuperseded
                ? (reasonByPredecessorId.get(pt.entryId) ?? pt.correctionReason)
                : pt.correctionReason;
              return (
                <tr
                  key={pt.entryId}
                  className={
                    isSuperseded ? "bg-[var(--surface-lilac)]/40 opacity-75" : ""
                  }
                >
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-[var(--brand-plum)]">
                    {pt.label}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {pt.measuredDate}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {pt.gestationWeeks !== null
                      ? `${pt.gestationWeeks} ${copy.weekShort}`
                      : en.clinicClinical.notRecorded}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-semibold">
                    {pt.weightKg.toFixed(1)} kg
                  </td>
                  <td className="px-3 py-2.5">
                    {formatOriginLabel(pt.origin, pt.clinicName)}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {formatVerificationLabel(pt.verificationStatus)}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isSuperseded
                          ? "border border-[#230A49]/15 bg-white text-[var(--text-muted)]"
                          : "bg-[var(--surface-lavender)] text-[var(--brand-plum)]"
                      }`}
                    >
                      {isSuperseded
                        ? en.childDetail.supersededBadge
                        : en.childDetail.currentBadge}
                    </span>
                    {displayReason ? (
                      <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                        <strong className="text-[var(--brand-plum)]">
                          {en.pregnancy.detail.reasonPrefix}
                        </strong>{" "}
                        {displayReason}
                      </p>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
