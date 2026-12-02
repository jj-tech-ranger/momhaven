import { ChildState, ImmunizationAntigen } from "@/generated/prisma/client";
import { type Clock, todayInNairobi } from "@/lib/clock";
import { parseIsoDateOnly } from "@/lib/pregnancy";

export const ANTIGEN_VALUES = [
  "BCG",
  "ORAL_POLIO",
  "IPV",
  "PENTAVALENT",
  "PCV",
  "ROTAVIRUS",
  "MEASLES_RUBELLA",
  "TYPHOID_CONJUGATE",
] as const;

export type AntigenCode = (typeof ANTIGEN_VALUES)[number];

export const ANTIGEN_MAP: Record<AntigenCode, ImmunizationAntigen> = {
  BCG: ImmunizationAntigen.BCG,
  ORAL_POLIO: ImmunizationAntigen.ORAL_POLIO,
  IPV: ImmunizationAntigen.IPV,
  PENTAVALENT: ImmunizationAntigen.PENTAVALENT,
  PCV: ImmunizationAntigen.PCV,
  ROTAVIRUS: ImmunizationAntigen.ROTAVIRUS,
  MEASLES_RUBELLA: ImmunizationAntigen.MEASLES_RUBELLA,
  TYPHOID_CONJUGATE: ImmunizationAntigen.TYPHOID_CONJUGATE,
};

export const ALLOWED_ANTIGENS: ReadonlyArray<ImmunizationAntigen> =
  ANTIGEN_VALUES.map((code) => ANTIGEN_MAP[code]);

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function computeSixthBirthdayIso(dobIso: string): string {
  const parsed = parseIsoDateOnly(dobIso);
  if (!parsed) {
    throw new Error(`Invalid date of birth: ${dobIso}`);
  }

  const year = parsed.getUTCFullYear();
  const month = parsed.getUTCMonth() + 1;
  const day = parsed.getUTCDate();

  const targetYear = year + 6;
  const targetDay =
    month === 2 && day === 29 && !isLeapYear(targetYear) ? 28 : day;

  return `${String(targetYear).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`;
}

export function isOnOrAfterSixthBirthday(
  dateIso: string,
  dobIso: string,
): boolean {
  return dateIso >= computeSixthBirthdayIso(dobIso);
}

export interface ElapsedAge {
  years: number;
  months: number;
  totalCompletedMonths: number;
  label: string;
}

export function computeElapsedAge(
  dobIso: string,
  referenceIso: string,
): ElapsedAge {
  const dob = parseIsoDateOnly(dobIso);
  const ref = parseIsoDateOnly(referenceIso);

  if (!dob || !ref || referenceIso <= dobIso) {
    return {
      years: 0,
      months: 0,
      totalCompletedMonths: 0,
      label: "0 months",
    };
  }

  const dobYear = dob.getUTCFullYear();
  const dobMonth = dob.getUTCMonth();
  const dobDay = dob.getUTCDate();

  const refYear = ref.getUTCFullYear();
  const refMonth = ref.getUTCMonth();
  const refDay = ref.getUTCDate();

  let totalCompletedMonths = (refYear - dobYear) * 12 + (refMonth - dobMonth);
  if (refDay < dobDay) {
    totalCompletedMonths -= 1;
  }

  totalCompletedMonths = Math.max(0, totalCompletedMonths);
  const years = Math.floor(totalCompletedMonths / 12);
  const months = totalCompletedMonths % 12;

  let label: string;
  if (years === 0) {
    label = `${months} ${months === 1 ? "month" : "months"}`;
  } else if (months === 0) {
    label = `${years} ${years === 1 ? "year" : "years"}`;
  } else {
    label = `${years} ${years === 1 ? "year" : "years"}, ${months} ${months === 1 ? "month" : "months"}`;
  }

  return {
    years,
    months,
    totalCompletedMonths,
    label,
  };
}

export function computeEffectiveChildState(
  storedState: ChildState,
  dobIso: string,
  clock?: Clock,
): ChildState {
  if (
    storedState === ChildState.ACTIVE &&
    isOnOrAfterSixthBirthday(todayInNairobi(clock), dobIso)
  ) {
    return ChildState.TRACKING_ENDED;
  }
  return storedState;
}
