"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { useState } from "react";
import type { RecordOrigin } from "@/generated/prisma/client";
import { en } from "@/lib/i18n";
import type { VerificationStatus } from "@/lib/pregnancy";

export interface GrowthPlotPoint {
  id: string;
  entryId: string;
  measuredDate: string;
  completedMonthsAtMeasurement: number;
  elapsedAgeLabel: string;
  weightKg: number | null;
  lengthHeightCm: number | null;
  isCurrent?: boolean;
  predecessorEntryId?: string | null;
  correctionReason?: string | null;
  origin: RecordOrigin;
  authorName: string;
  clinicName: string | null;
  verificationStatus: VerificationStatus;
}

interface GrowthPlotProps {
  points: ReadonlyArray<GrowthPlotPoint>;
}

interface SeriesPoint {
  id: string;
  dateIso: string;
  dayNumber: number;
  months: number;
  value: number;
}

const SVG_WIDTH = 440;
const SVG_HEIGHT = 210;
const PLOT_LEFT = 58;
const PLOT_RIGHT = 420;
const PLOT_TOP = 18;
const PLOT_BOTTOM = 160;

function isoToUtcDay(isoDate: string): number {
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

function formatAxisNumber(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function SingleMetricPlot({
  title,
  ariaLabel,
  unit,
  series,
}: {
  title: string;
  ariaLabel: string;
  unit: string;
  series: ReadonlyArray<SeriesPoint>;
}) {
  const first = series[0];
  const last = series[series.length - 1];
  if (!first || !last) {
    return null;
  }

  const plotWidth = PLOT_RIGHT - PLOT_LEFT;
  const plotHeight = PLOT_BOTTOM - PLOT_TOP;

  const minDay = first.dayNumber;
  const maxDay = last.dayNumber;
  const daySpan = maxDay - minDay;

  let minVal = first.value;
  let maxVal = first.value;
  for (const pt of series) {
    if (pt.value < minVal) minVal = pt.value;
    if (pt.value > maxVal) maxVal = pt.value;
  }

  const rawSpan = maxVal - minVal;
  const pad = rawSpan > 0 ? rawSpan * 0.15 : Math.max(1, minVal * 0.15);
  const minY = Math.max(0, minVal - pad);
  const maxY = maxVal + pad;
  const ySpan = maxY - minY || 1;

  const plotted = series.map((pt) => {
    const x =
      daySpan === 0
        ? PLOT_LEFT + plotWidth / 2
        : PLOT_LEFT + ((pt.dayNumber - minDay) / daySpan) * plotWidth;
    const y = PLOT_BOTTOM - ((pt.value - minY) / ySpan) * plotHeight;
    return { ...pt, x, y };
  });

  const yTicks = [0, 1, 2, 3].map((step) => {
    const ratio = step / 3;
    const value = minY + ratio * ySpan;
    const y = PLOT_BOTTOM - ratio * plotHeight;
    return { value, y };
  });

  const xTickIndices: number[] =
    plotted.length === 1
      ? [0]
      : plotted.length === 2
        ? [0, 1]
        : [0, Math.floor((plotted.length - 1) / 2), plotted.length - 1];

  const polylinePoints = plotted
    .map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="rounded-2xl border border-[#230A49]/10 bg-white p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-bold text-[var(--brand-plum)]">{title}</h3>
        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
          {unit}
        </span>
      </div>
      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
        {en.childDetail.growth.plotSubtitle}
      </p>
      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
          role="img"
          aria-label={ariaLabel}
          className="h-auto w-full min-w-[300px]"
        >
          {/* Horizontal gridlines & Y-axis labels with explicit unit */}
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
                {`${formatAxisNumber(tick.value)} ${unit}`}
              </text>
            </g>
          ))}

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

          {/* Connecting line across current measurement points only */}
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
            <g key={pt.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r="4.5"
                fill="#5B21B6"
                stroke="#FFFFFF"
                strokeWidth="2"
              >
                <title>
                  {`${pt.dateIso} (${pt.months}${en.childDetail.growth.monthShort}): ${pt.value} ${unit}`}
                </title>
              </circle>
            </g>
          ))}

          {/* X-axis tick labels */}
          {xTickIndices.map((idx) => {
            const pt = plotted[idx];
            if (!pt) {
              return null;
            }
            const anchor =
              plotted.length === 1
                ? "middle"
                : idx === 0
                  ? "start"
                  : idx === plotted.length - 1
                    ? "end"
                    : "middle";
            return (
              <g key={`${pt.id}-tick`}>
                <line
                  x1={pt.x}
                  y1={PLOT_BOTTOM}
                  x2={pt.x}
                  y2={PLOT_BOTTOM + 4}
                  stroke="#9A72C8"
                  strokeWidth="1"
                />
                <text
                  x={pt.x}
                  y={PLOT_BOTTOM + 16}
                  textAnchor={anchor}
                  fontSize="10"
                  fontWeight="600"
                  fill="#230A49"
                >
                  {`${pt.months}${en.childDetail.growth.monthShort}`}
                </text>
                <text
                  x={pt.x}
                  y={PLOT_BOTTOM + 30}
                  textAnchor={anchor}
                  fontSize="9"
                  fill="#5A506F"
                >
                  {pt.dateIso}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function formatOriginLabel(origin: RecordOrigin, clinicName: string | null): string {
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

export function GrowthPlot({ points }: GrowthPlotProps) {
  const [showSuperseded, setShowSuperseded] = useState(false);

  const currentPoints = points.filter((pt) => pt.isCurrent !== false);
  const supersededPoints = points.filter((pt) => pt.isCurrent === false);

  const reasonByPredecessorId = new Map<string, string>();
  for (const pt of points) {
    if (pt.predecessorEntryId && pt.correctionReason) {
      reasonByPredecessorId.set(pt.predecessorEntryId, pt.correctionReason);
    }
  }

  const weightSeries: SeriesPoint[] = currentPoints.flatMap((pt) =>
    pt.weightKg !== null
      ? [
          {
            id: pt.id,
            dateIso: pt.measuredDate,
            dayNumber: isoToUtcDay(pt.measuredDate),
            months: pt.completedMonthsAtMeasurement,
            value: pt.weightKg,
          },
        ]
      : [],
  );

  const lengthSeries: SeriesPoint[] = currentPoints.flatMap((pt) =>
    pt.lengthHeightCm !== null
      ? [
          {
            id: pt.id,
            dateIso: pt.measuredDate,
            dayNumber: isoToUtcDay(pt.measuredDate),
            months: pt.completedMonthsAtMeasurement,
            value: pt.lengthHeightCm,
          },
        ]
      : [],
  );

  const visibleTableRows = showSuperseded
    ? [...currentPoints, ...supersededPoints]
    : currentPoints;

  return (
    <div className="space-y-4">
      {currentPoints.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)]">
          {en.childDetail.growth.plotSubtitle}
        </p>
      ) : null}

      <SingleMetricPlot
        title={en.childDetail.growth.weightChartTitle}
        ariaLabel={en.childDetail.growth.weightChartAria}
        unit="kg"
        series={weightSeries}
      />

      <SingleMetricPlot
        title={en.childDetail.growth.lengthChartTitle}
        ariaLabel={en.childDetail.growth.lengthChartAria}
        unit="cm"
        series={lengthSeries}
      />

      {/* Accessible HTML data table with optional superseded history disclosure */}
      <div className="overflow-x-auto rounded-2xl border border-[#230A49]/10 bg-white">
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
                  ? en.childDetail.hideSupersededGrowthButton
                  : `${en.childDetail.showSupersededGrowthButton} (${supersededPoints.length})`}
              </span>
            </button>
          </div>
        ) : null}

        <table className="w-full border-collapse text-left text-xs">
          <caption className="sr-only">
            {en.childDetail.growth.tableCaption}
          </caption>
          <thead>
            <tr className="border-b border-[#230A49]/10 bg-[var(--surface-lilac)] text-[var(--brand-plum)]">
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colDate}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colAgeMonths}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colWeight}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colLength}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colSource}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colVerification}
              </th>
              <th scope="col" className="px-3 py-2.5 font-bold">
                {en.childDetail.growth.colStatus}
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
                    {pt.measuredDate}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    {pt.elapsedAgeLabel} ({pt.completedMonthsAtMeasurement}
                    {en.childDetail.growth.monthShort})
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {pt.weightKg !== null
                      ? pt.weightKg.toFixed(2)
                      : en.childDetail.growth.notRecorded}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 font-medium">
                    {pt.lengthHeightCm !== null
                      ? pt.lengthHeightCm.toFixed(1)
                      : en.childDetail.growth.notRecorded}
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
    </div>
  );
}
