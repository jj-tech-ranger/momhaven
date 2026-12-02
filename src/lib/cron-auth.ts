import { timingSafeEqual } from "node:crypto";
import { systemClock } from "@/lib/clock";

export function isValidCronSecret(request: Request): boolean {
  const expected = process.env.CRON_SECRET?.trim() ?? "";
  const provided = request.headers.get("x-cron-secret")?.trim() ?? "";
  if (expected.length === 0 || provided.length === 0) {
    return false;
  }

  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Resolves the effective timestamp for scheduled endpoints.
 * Only when `NODE_ENV === "test"` does the endpoint accept an optional
 * `{ nowIso }` override body for deterministic automated testing.
 */
export async function resolveCronNow(request: Request): Promise<Date> {
  let now = systemClock.now();
  if (process.env.NODE_ENV !== "test") {
    return now;
  }

  const rawText = await request.text();
  if (rawText.trim().length === 0) {
    return now;
  }

  try {
    const parsed = JSON.parse(rawText) as { nowIso?: unknown };
    if (
      typeof parsed.nowIso === "string" &&
      !Number.isNaN(Date.parse(parsed.nowIso))
    ) {
      now = new Date(parsed.nowIso);
    }
  } catch {
    // Ignore malformed optional override body and fall back to the system clock.
  }

  return now;
}
