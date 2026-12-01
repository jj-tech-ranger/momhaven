import { ReminderPlanState } from "@/generated/prisma/client";
import { type Clock, todayInNairobi } from "@/lib/clock";
import { parseIsoDateOnly } from "@/lib/pregnancy";

const NAIROBI_TIMEZONE = "Africa/Nairobi";
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;

export type ReminderDisplayGroup =
  | "UPCOMING"
  | "MARKED_DONE"
  | "DATE_PASSED"
  | "CANCELLED"
  | "RESCHEDULED";

export function toNairobiDateIso(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: NAIROBI_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function toNairobiTimeHHMM(date: Date): string {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: NAIROBI_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts = formatter.formatToParts(date);
  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${hour}:${minute}`;
}

export function computeNotifyAt(visitScheduledFor: Date): Date {
  const visitDateIso = toNairobiDateIso(visitScheduledFor);
  const visitMidnightUtc = parseIsoDateOnly(visitDateIso);
  if (!visitMidnightUtc) {
    throw new Error(`Unable to compute Nairobi date for ${visitScheduledFor.toISOString()}`);
  }
  // Day prior at 09:00:00 Africa/Nairobi (UTC+3) === 06:00:00.000Z
  return new Date(visitMidnightUtc.getTime() - MS_PER_DAY + SIX_HOURS_MS);
}

export function isWithinQuietHours(
  nowHHMM: string,
  quietStartHHMM: string,
  quietEndHHMM: string,
): boolean {
  if (quietStartHHMM === quietEndHHMM) {
    return false;
  }
  if (quietStartHHMM > quietEndHHMM) {
    // Overnight window, e.g. 21:00 -> 07:00
    return nowHHMM >= quietStartHHMM || nowHHMM < quietEndHHMM;
  }
  // Same-day window, e.g. 13:00 -> 15:00
  return nowHHMM >= quietStartHHMM && nowHHMM < quietEndHHMM;
}

export function buildNeutralReminderEmail(visitDateIso: string): {
  subject: string;
  text: string;
} {
  return {
    subject: "A reminder from MomHaven",
    text: `You have a reminder for ${visitDateIso}. Open MomHaven to see the details.`,
  };
}

export function deriveReminderDisplayGroup(
  plan: {
    state: ReminderPlanState;
    visitScheduledFor: Date;
    motherCompletion: { completedAt: Date } | null;
  },
  clock?: Clock,
): ReminderDisplayGroup {
  if (plan.state === ReminderPlanState.CANCELLED) {
    return "CANCELLED";
  }
  if (plan.state === ReminderPlanState.SUPERSEDED) {
    return "RESCHEDULED";
  }
  if (plan.motherCompletion !== null) {
    return "MARKED_DONE";
  }
  if (
    plan.state === ReminderPlanState.EXPIRED ||
    toNairobiDateIso(plan.visitScheduledFor) < todayInNairobi(clock)
  ) {
    return "DATE_PASSED";
  }
  return "UPCOMING";
}
