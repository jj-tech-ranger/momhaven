import "dotenv/config";
import { randomUUID } from "node:crypto";
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as resetConfirmPost } from "@/app/api/auth/password-reset/confirm/route";
import { POST as resetRequestPost } from "@/app/api/auth/password-reset/request/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as resendVerificationPost } from "@/app/api/auth/resend-verification/route";
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import { UserRole } from "@/generated/prisma/client";
import {
  buildVerificationEmail,
  type SendNeutralEmailParams,
  sendNeutralEmail,
  setTestEmailObserver,
} from "@/lib/email";
import { prisma } from "@/lib/prisma";
import { clearRateLimits } from "@/lib/rate-limit";
import { SESSION_COOKIE_NAME } from "@/lib/session";

const BASE_URL = "http://localhost:3000";

function jsonRequest(
  path: string,
  body: Record<string, unknown>,
  cookieHeader?: string,
  extraHeaders?: Record<string, string>,
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: BASE_URL,
    ...extraHeaders,
  };
  if (cookieHeader) {
    headers.cookie = cookieHeader;
  }

  return new Request(`${BASE_URL}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function extractTokenFromOutbox(
  messages: ReadonlyArray<SendNeutralEmailParams>,
  routeFragment: string,
): string | null {
  const pattern = new RegExp(`${routeFragment}\\?token=([^\\s]+)`);
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const bodyText = messages[i]?.text ?? "";
    const match = pattern.exec(bodyText);
    if (match?.[1]) {
      return decodeURIComponent(match[1]);
    }
  }
  return null;
}

function extractSessionCookie(response: Response): string | null {
  const setCookie = response.headers.get("set-cookie");
  if (!setCookie) {
    return null;
  }
  const match = new RegExp(`${SESSION_COOKIE_NAME}=([^;]+)`).exec(setCookie);
  return match?.[1] ?? null;
}

describe("email helper token redaction and fail-closed production delivery", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("redacts auth links in non-production console logs and fails closed when unconfigured in production", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("RESEND_FROM_EMAIL", "");

    const infoSpy = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);
    const errorSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);

    const secretToken = "super-secret-raw-token-12345";
    const devResult = await sendNeutralEmail({
      to: "mother@demo.momhaven.test",
      ...buildVerificationEmail(
        `${BASE_URL}/verify-email?token=${secretToken}`,
      ),
    });
    expect(devResult).toEqual({ delivered: true, mode: "console" });

    const loggedLines = infoSpy.mock.calls
      .map((args) => args.map((arg) => String(arg)).join(" "))
      .join("\n");
    expect(loggedLines).toContain("[redacted auth link]");
    expect(loggedLines).not.toContain(secretToken);
    expect(loggedLines).not.toContain("?token=");

    vi.stubEnv("NODE_ENV", "production");
    const prodResult = await sendNeutralEmail({
      to: "mother@demo.momhaven.test",
      ...buildVerificationEmail(
        `${BASE_URL}/verify-email?token=${secretToken}`,
      ),
    });
    expect(prodResult).toEqual({ delivered: false, mode: "unconfigured" });
    expect(errorSpy).toHaveBeenCalledOnce();
  });
});

describe("auth API routes end-to-end", () => {
  const testEmail = `test.auth.${randomUUID()}@demo.momhaven.test`;

  beforeEach(() => {
    clearRateLimits();
  });

  afterEach(() => {
    clearRateLimits();
    setTestEmailObserver(null);
  });

  afterAll(async () => {
    const testUser = await prisma.userAccount.findUnique({
      where: { email: testEmail },
      include: { mother: true },
    });

    if (testUser) {
      if (testUser.mother) {
        await prisma.reminderPreference.deleteMany({
          where: { motherId: testUser.mother.id },
        });
        await prisma.mother.delete({
          where: { id: testUser.mother.id },
        });
      }

      await prisma.authToken.deleteMany({
        where: { userId: testUser.id },
      });
      await prisma.userSession.deleteMany({
        where: { userId: testUser.id },
      });
      await prisma.userAccount.update({
        where: { id: testUser.id },
        data: { isActive: false },
      });
    }

    await prisma.$disconnect();
  });

  it("handles enumeration-safe registration, resend-verification token rotation, email verification, login, session checks, password reset, and logout", async () => {
    const originalSyntheticMode = process.env.SYNTHETIC_MODE;
    const originalInviteCode = process.env.DEMO_INVITE_CODE;
    const originalResendKey = process.env.RESEND_API_KEY;
    const originalAppUrl = process.env.APP_URL;

    const effectiveInviteCode =
      originalInviteCode && originalInviteCode.trim().length > 0
        ? originalInviteCode.trim()
        : "MOMHAVEN-TEST-INVITE";

    process.env.SYNTHETIC_MODE = "true";
    process.env.DEMO_INVITE_CODE = effectiveInviteCode;
    process.env.RESEND_API_KEY = "";
    process.env.APP_URL = BASE_URL;

    const outbox: SendNeutralEmailParams[] = [];
    setTestEmailObserver((msg) => {
      outbox.push(msg);
    });

    const consoleSpy = vi
      .spyOn(console, "info")
      .mockImplementation(() => undefined);

    try {
      const initialPassword = "MotherPassword2026!";
      const updatedPassword = "NewMotherPassword2026!";

      // 1. Registration with wrong inviteCode fails with 400
      const badInviteRes = await registerPost(
        jsonRequest("/api/auth/register", {
          fullName: "Synthetic Test Mother",
          dateOfBirth: "1996-05-14",
          email: testEmail,
          phone: "+254700000001",
          password: initialPassword,
          inviteCode: "WRONG-INVITE-CODE",
        }),
      );
      expect(badInviteRes.status).toBe(400);
      expect(badInviteRes.headers.get("cache-control")).toBe(
        "no-store, private",
      );
      const badInviteJson = (await badInviteRes.json()) as {
        data: null;
        error: { code: string };
      };
      expect(badInviteJson.error.code).toBe("INVALID_INVITE_CODE");

      // 2. Registration with valid DEMO_INVITE_CODE returns neutral 200
      const registerRes = await registerPost(
        jsonRequest("/api/auth/register", {
          fullName: "Synthetic Test Mother",
          dateOfBirth: "1996-05-14",
          email: testEmail,
          phone: "+254700000001",
          password: initialPassword,
          inviteCode: effectiveInviteCode,
        }),
      );
      expect(registerRes.status).toBe(200);
      const registerJson = (await registerRes.json()) as {
        data: { message: string };
      };
      expect(registerJson).toEqual({
        data: {
          message:
            "If your details are eligible, a verification email has been sent. Please check your inbox.",
        },
      });

      const firstVerifyToken = extractTokenFromOutbox(outbox, "/verify-email");
      expect(firstVerifyToken).not.toBeNull();
      if (!firstVerifyToken) {
        return;
      }

      // Console logs must never contain raw tokens or ?token= URLs
      const consoleOutput = consoleSpy.mock.calls
        .map((args) => args.map((arg) => String(arg)).join(" "))
        .join("\n");
      expect(consoleOutput).not.toContain(firstVerifyToken);
      expect(consoleOutput).not.toContain("?token=");

      // 3. Re-registering an already-existing email returns the EXACT same 200 status and identical body
      const duplicateRegisterRes = await registerPost(
        jsonRequest("/api/auth/register", {
          fullName: "Another Name",
          dateOfBirth: "1996-05-14",
          email: testEmail,
          password: initialPassword,
          inviteCode: effectiveInviteCode,
        }),
      );
      expect(duplicateRegisterRes.status).toBe(registerRes.status);
      const duplicateJson = (await duplicateRegisterRes.json()) as {
        data: { message: string };
      };
      expect(duplicateJson).toEqual(registerJson);

      // 4. Resend verification returns identical neutral 200 for unknown and existing unverified emails,
      //    invalidates the previous token, and issues a working new token
      const outboxBeforeUnknownResend = outbox.length;
      const unknownResendRes = await resendVerificationPost(
        jsonRequest("/api/auth/resend-verification", {
          email: `unknown.${randomUUID()}@demo.momhaven.test`,
        }),
      );
      expect(unknownResendRes.status).toBe(200);
      const unknownResendJson = (await unknownResendRes.json()) as {
        data: { message: string };
      };
      expect(outbox.length).toBe(outboxBeforeUnknownResend);

      const resendRes = await resendVerificationPost(
        jsonRequest("/api/auth/resend-verification", {
          email: testEmail,
        }),
      );
      expect(resendRes.status).toBe(200);
      const resendJson = (await resendRes.json()) as {
        data: { message: string };
      };
      expect(resendJson).toEqual(unknownResendJson);

      const secondVerifyToken = extractTokenFromOutbox(outbox, "/verify-email");
      expect(secondVerifyToken).not.toBeNull();
      expect(secondVerifyToken).not.toBe(firstVerifyToken);
      if (!secondVerifyToken) {
        return;
      }

      // Old verification token is now invalidated (400)
      const staleVerifyRes = await verifyEmailPost(
        jsonRequest("/api/auth/verify-email", { token: firstVerifyToken }),
      );
      expect(staleVerifyRes.status).toBe(400);

      // 5. Logging in before email verification fails with neutral 401
      const unverifiedLoginRes = await loginPost(
        jsonRequest("/api/auth/login", {
          email: testEmail,
          password: initialPassword,
        }),
      );
      expect(unverifiedLoginRes.status).toBe(401);
      const unverifiedJson = (await unverifiedLoginRes.json()) as {
        error: { code: string };
      };
      expect(unverifiedJson.error.code).toBe("INVALID_CREDENTIALS");

      // 6. Verifying email with the newly issued token succeeds (200)
      const verifyRes = await verifyEmailPost(
        jsonRequest("/api/auth/verify-email", { token: secondVerifyToken }),
      );
      expect(verifyRes.status).toBe(200);
      const verifyJson = (await verifyRes.json()) as {
        data: { verified: boolean };
      };
      expect(verifyJson.data.verified).toBe(true);

      // 7. Logging in after verification returns 200 and sets HttpOnly cookie
      const loginRes = await loginPost(
        jsonRequest("/api/auth/login", {
          email: testEmail,
          password: initialPassword,
        }),
      );
      expect(loginRes.status).toBe(200);
      const setCookieHeader = loginRes.headers.get("set-cookie") ?? "";
      expect(setCookieHeader.toLowerCase()).toContain("httponly");
      const firstCookieValue = extractSessionCookie(loginRes);
      expect(firstCookieValue).not.toBeNull();
      if (!firstCookieValue) {
        return;
      }

      // 8. GET /api/auth/me with cookie returns MOTHER; without cookie returns 401
      const unauthMeRes = await meGet(
        new Request(`${BASE_URL}/api/auth/me`, { method: "GET" }),
      );
      expect(unauthMeRes.status).toBe(401);

      const authMeRes = await meGet(
        new Request(`${BASE_URL}/api/auth/me`, {
          method: "GET",
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=${firstCookieValue}`,
          },
        }),
      );
      expect(authMeRes.status).toBe(200);
      const authMeJson = (await authMeRes.json()) as {
        data: {
          user: {
            email: string;
            role: UserRole;
            motherId: string | null;
          };
        };
      };
      expect(authMeJson.data.user.email).toBe(testEmail);
      expect(authMeJson.data.user.role).toBe(UserRole.MOTHER);
      expect(authMeJson.data.user.motherId).not.toBeNull();

      // 9. Request password reset & confirm -> updates password and revokes earlier session
      const resetReqRes = await resetRequestPost(
        jsonRequest("/api/auth/password-reset/request", { email: testEmail }),
      );
      expect(resetReqRes.status).toBe(200);

      const resetToken = extractTokenFromOutbox(outbox, "/reset-password");
      expect(resetToken).not.toBeNull();
      if (!resetToken) {
        return;
      }

      const resetConfirmRes = await resetConfirmPost(
        jsonRequest("/api/auth/password-reset/confirm", {
          token: resetToken,
          newPassword: updatedPassword,
        }),
      );
      expect(resetConfirmRes.status).toBe(200);

      // Earlier session must now be rejected
      const staleMeRes = await meGet(
        new Request(`${BASE_URL}/api/auth/me`, {
          method: "GET",
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=${firstCookieValue}`,
          },
        }),
      );
      expect(staleMeRes.status).toBe(401);

      // Old password fails, new password succeeds
      const oldPasswordLoginRes = await loginPost(
        jsonRequest("/api/auth/login", {
          email: testEmail,
          password: initialPassword,
        }),
      );
      expect(oldPasswordLoginRes.status).toBe(401);

      const newPasswordLoginRes = await loginPost(
        jsonRequest("/api/auth/login", {
          email: testEmail,
          password: updatedPassword,
        }),
      );
      expect(newPasswordLoginRes.status).toBe(200);
      const secondCookieValue = extractSessionCookie(newPasswordLoginRes);
      expect(secondCookieValue).not.toBeNull();
      if (!secondCookieValue) {
        return;
      }

      // 10. Logout revokes the active session
      const logoutRes = await logoutPost(
        jsonRequest(
          "/api/auth/logout",
          {},
          `${SESSION_COOKIE_NAME}=${secondCookieValue}`,
        ),
      );
      expect(logoutRes.status).toBe(200);

      const postLogoutMeRes = await meGet(
        new Request(`${BASE_URL}/api/auth/me`, {
          method: "GET",
          headers: {
            cookie: `${SESSION_COOKIE_NAME}=${secondCookieValue}`,
          },
        }),
      );
      expect(postLogoutMeRes.status).toBe(401);
    } finally {
      consoleSpy.mockRestore();

      if (originalSyntheticMode === undefined) {
        delete process.env.SYNTHETIC_MODE;
      } else {
        process.env.SYNTHETIC_MODE = originalSyntheticMode;
      }

      if (originalInviteCode === undefined) {
        delete process.env.DEMO_INVITE_CODE;
      } else {
        process.env.DEMO_INVITE_CODE = originalInviteCode;
      }

      if (originalResendKey === undefined) {
        delete process.env.RESEND_API_KEY;
      } else {
        process.env.RESEND_API_KEY = originalResendKey;
      }

      if (originalAppUrl === undefined) {
        delete process.env.APP_URL;
      } else {
        process.env.APP_URL = originalAppUrl;
      }
    }
  }, 60_000);

  it("enforces sliding-window rate limiting on auth endpoints returning 429 with Retry-After", async () => {
    const rateLimitedEmail = `ratelimit.${randomUUID()}@demo.momhaven.test`;
    const testIpHeaders = { "x-forwarded-for": "203.0.113.77" };

    // Email limit on resend-verification is 3 per 60s window
    for (let i = 0; i < 3; i += 1) {
      const okRes = await resendVerificationPost(
        jsonRequest(
          "/api/auth/resend-verification",
          { email: rateLimitedEmail },
          undefined,
          testIpHeaders,
        ),
      );
      expect(okRes.status).toBe(200);
    }

    const blockedRes = await resendVerificationPost(
      jsonRequest(
        "/api/auth/resend-verification",
        { email: rateLimitedEmail },
        undefined,
        testIpHeaders,
      ),
    );
    expect(blockedRes.status).toBe(429);
    const retryAfter = blockedRes.headers.get("retry-after");
    expect(retryAfter).not.toBeNull();
    expect(Number(retryAfter)).toBeGreaterThanOrEqual(1);

    const blockedJson = (await blockedRes.json()) as {
      data: null;
      error: { code: string; message: string };
    };
    expect(blockedJson.error.code).toBe("RATE_LIMITED");
    expect(blockedJson.error.message).toBe(
      "Too many attempts. Please wait a moment and try again.",
    );
  });
});
