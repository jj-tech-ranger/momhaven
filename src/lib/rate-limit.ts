import { NextResponse } from "next/server";
import type { ApiErrorBody } from "@/lib/api";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export interface RateLimitCheckParams {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}

const MAX_TRACKED_KEYS = 10_000;
const RATE_LIMITED_MESSAGE =
  "Too many attempts. Please wait a moment and try again.";

const slidingWindowStore = new Map<string, number[]>();

export function clearRateLimits(): void {
  slidingWindowStore.clear();
}

export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 128) {
      return firstIp;
    }
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length > 0 && realIp.length <= 128) {
    return realIp;
  }

  return "127.0.0.1";
}

function pruneExpiredKeys(nowMs: number, maxWindowMs: number): void {
  if (slidingWindowStore.size < MAX_TRACKED_KEYS) {
    return;
  }

  const cutoff = nowMs - maxWindowMs;
  for (const [storedKey, timestamps] of slidingWindowStore.entries()) {
    const active = timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      slidingWindowStore.delete(storedKey);
    } else {
      slidingWindowStore.set(storedKey, active);
    }
  }
}

export function checkRateLimit(params: RateLimitCheckParams): RateLimitResult {
  const { key, limit, windowMs } = params;
  const nowMs = params.nowMs ?? Date.now();
  const windowStart = nowMs - windowMs;

  pruneExpiredKeys(nowMs, Math.max(windowMs, 15 * 60 * 1000));

  const existing = slidingWindowStore.get(key) ?? [];
  const activeTimestamps = existing.filter((ts) => ts > windowStart);

  if (activeTimestamps.length >= limit) {
    slidingWindowStore.set(key, activeTimestamps);
    const oldestActive = activeTimestamps[0] ?? nowMs;
    const msUntilSlotFrees = Math.max(1_000, oldestActive + windowMs - nowMs);
    const retryAfterSeconds = Math.max(1, Math.ceil(msUntilSlotFrees / 1_000));
    return {
      allowed: false,
      retryAfterSeconds,
    };
  }

  activeTimestamps.push(nowMs);
  slidingWindowStore.set(key, activeTimestamps);

  return {
    allowed: true,
    retryAfterSeconds: 0,
  };
}

export function rateLimitExceededResponse(
  retryAfterSeconds: number,
): NextResponse<ApiErrorBody> {
  return NextResponse.json(
    {
      data: null,
      error: {
        code: "RATE_LIMITED",
        message: RATE_LIMITED_MESSAGE,
      },
    },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store, private",
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))),
      },
    },
  );
}
