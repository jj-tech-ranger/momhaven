export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

const nairobiDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatNairobiDate(date: Date): string {
  return nairobiDateFormatter.format(date);
}

export function todayInNairobi(clock: Clock = systemClock): string {
  return formatNairobiDate(clock.now());
}
