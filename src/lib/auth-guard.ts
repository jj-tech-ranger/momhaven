import type { NextResponse } from "next/server";
import type { UserRole } from "@/generated/prisma/client";
import { jsonError } from "@/lib/api";
import {
  type AuthenticatedUser,
  getSessionUser,
  SESSION_COOKIE_NAME,
} from "@/lib/session";

type RequestWithCookies = Request & {
  cookies?: {
    get?: (name: string) => { value: string } | undefined;
  };
};

function tryParseOrigin(value: string | undefined | null): string | null {
  if (!value || value.trim().length === 0) {
    return null;
  }

  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

export function verifySameOrigin(request: Request): boolean {
  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    return true;
  }

  const parsedHeaderOrigin = tryParseOrigin(originHeader);
  if (!parsedHeaderOrigin) {
    return false;
  }

  const allowedOrigins = new Set<string>();
  const requestOrigin = tryParseOrigin(request.url);
  if (requestOrigin) {
    allowedOrigins.add(requestOrigin);
  }

  const appOrigin = tryParseOrigin(process.env.APP_URL);
  if (appOrigin) {
    allowedOrigins.add(appOrigin);
  }

  return allowedOrigins.has(parsedHeaderOrigin);
}

export function getRequestSessionToken(request: Request): string | null {
  if ("cookies" in request) {
    const cookieValue = (request as RequestWithCookies).cookies?.get?.(
      SESSION_COOKIE_NAME,
    )?.value;
    if (cookieValue && cookieValue.trim().length > 0) {
      return cookieValue.trim();
    }
  }

  const cookieHeader = request.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }

  for (const part of cookieHeader.split(";")) {
    const trimmed = part.trim();
    const separatorIndex = trimmed.indexOf("=");
    if (separatorIndex <= 0) {
      continue;
    }

    const name = trimmed.slice(0, separatorIndex).trim();
    if (name !== SESSION_COOKIE_NAME) {
      continue;
    }

    const rawValue = trimmed.slice(separatorIndex + 1).trim();
    if (rawValue.length === 0) {
      return null;
    }

    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return null;
}

export type AuthGuardResult =
  | { ok: true; user: AuthenticatedUser }
  | { ok: false; response: NextResponse };

export async function requireAuth(
  request: Request,
  allowedRoles?: ReadonlyArray<UserRole>,
): Promise<AuthGuardResult> {
  const token = getRequestSessionToken(request);
  const user = await getSessionUser(token);

  if (!user) {
    return {
      ok: false,
      response: jsonError("UNAUTHORIZED", "Please sign in to continue.", 401),
    };
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: jsonError(
        "FORBIDDEN",
        "This page or record is not available.",
        403,
      ),
    };
  }

  return { ok: true, user };
}
