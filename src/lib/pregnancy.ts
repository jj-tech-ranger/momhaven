import { PregnancyState, RecordOrigin } from "@/generated/prisma/client";
import { type Clock, todayInNairobi } from "@/lib/clock";

const ISO_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export type VerificationStatus = "NOT_APPLICABLE" | "VERIFIED" | "UNVERIFIED";

export type GestationalEstimate = {
  weeks: number;
  basisSource: "CLINIC_RECORDED" | "MOTHER_REPORTED";
  basisLmpDate: string;
  clinicName: string | null;
  differsFromMother: boolean;
};

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function parseIsoDateOnly(value: string): Date | null {
  const match = ISO_DATE_ONLY_REGEX.exec(value);
  if (!match) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return null;
  }

  return parsed;
}

export function formatDateOnly(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function isFutureInNairobi(isoDate: string, clock?: Clock): boolean {
  return isoDate > todayInNairobi(clock);
}

export function computeGestationalEstimate(params: {
  state: PregnancyState;
  motherLmpDate: string | null;
  clinicLmpDate: string | null;
  clinicName?: string | null;
  clock?: Clock;
}): GestationalEstimate | null {
  if (params.state !== PregnancyState.ACTIVE) {
    return null;
  }

  let basisLmpDate: string;
  let basisSource: "CLINIC_RECORDED" | "MOTHER_REPORTED";
  let clinicName: string | null;
  let differsFromMother: boolean;

  if (params.clinicLmpDate && params.motherLmpDate) {
    basisLmpDate = params.clinicLmpDate;
    basisSource = "CLINIC_RECORDED";
    clinicName = params.clinicName ?? null;
    differsFromMother = params.clinicLmpDate !== params.motherLmpDate;
  } else if (params.clinicLmpDate) {
    basisLmpDate = params.clinicLmpDate;
    basisSource = "CLINIC_RECORDED";
    clinicName = params.clinicName ?? null;
    differsFromMother = false;
  } else if (params.motherLmpDate) {
    basisLmpDate = params.motherLmpDate;
    basisSource = "MOTHER_REPORTED";
    clinicName = null;
    differsFromMother = false;
  } else {
    return null;
  }

  const basisDate = parseIsoDateOnly(basisLmpDate);
  const todayDate = parseIsoDateOnly(todayInNairobi(params.clock));

  if (!basisDate || !todayDate) {
    return null;
  }

  const diffDays = Math.floor(
    (todayDate.getTime() - basisDate.getTime()) / MS_PER_DAY,
  );

  if (diffDays < 0) {
    return null;
  }

  return {
    weeks: Math.floor(diffDays / 7),
    basisSource,
    basisLmpDate,
    clinicName,
    differsFromMother,
  };
}

export interface CurrentDatingSnapshot {
  lmpDate: Date | null;
  isCurrent: boolean;
  entry: {
    origin: RecordOrigin;
    entryTimestamp: Date;
    creatingClinic: { name: string } | null;
  };
}

export function computeEstimateFromDatingEntries(
  state: PregnancyState,
  datingEntries: ReadonlyArray<CurrentDatingSnapshot>,
  clock?: Clock,
): GestationalEstimate | null {
  const currentEntries = datingEntries
    .filter((item) => item.isCurrent)
    .sort(
      (a, b) =>
        b.entry.entryTimestamp.getTime() - a.entry.entryTimestamp.getTime(),
    );

  const clinicEntry = currentEntries.find(
    (item) =>
      item.entry.origin === RecordOrigin.CLINIC_RECORDED &&
      item.lmpDate !== null,
  );
  const motherEntry = currentEntries.find(
    (item) =>
      item.entry.origin === RecordOrigin.MOTHER_REPORTED &&
      item.lmpDate !== null,
  );

  return computeGestationalEstimate({
    state,
    motherLmpDate: motherEntry?.lmpDate
      ? formatDateOnly(motherEntry.lmpDate)
      : null,
    clinicLmpDate: clinicEntry?.lmpDate
      ? formatDateOnly(clinicEntry.lmpDate)
      : null,
    clinicName: clinicEntry?.entry.creatingClinic?.name ?? null,
    clock,
  });
}

export function deriveVerificationStatus(
  origin: RecordOrigin,
  hasVerificationEvent: boolean,
): VerificationStatus {
  if (origin === RecordOrigin.MOTHER_REPORTED) {
    return "NOT_APPLICABLE";
  }
  return hasVerificationEvent ? "VERIFIED" : "UNVERIFIED";
}

export interface AuthorUserSummary {
  email: string;
  mother: { fullName: string } | null;
  clinicStaffIdentity: { fullName: string } | null;
  clinicFacility: { name: string } | null;
}

export function resolveAuthorName(authorUser: AuthorUserSummary): string {
  return (
    authorUser.mother?.fullName ??
    authorUser.clinicStaffIdentity?.fullName ??
    authorUser.clinicFacility?.name ??
    authorUser.email
  );
}
