import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as meGet } from "@/app/api/auth/me/route";
import { POST as resetConfirmPost } from "@/app/api/auth/password-reset/confirm/route";
import { POST as resetRequestPost } from "@/app/api/auth/password-reset/request/route";
import { POST as registerPost } from "@/app/api/auth/register/route";
import { POST as verifyEmailPost } from "@/app/api/auth/verify-email/route";
import { UserRole } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE_NAME } from "@/lib/session";

const BASE_URL = "http://localhost:3000";

function jsonRequest(
  path: string,
  body: Record<string, unknown>,
  cookieHeader?: string,
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    origin: BASE_URL,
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

function extractTokenFromLogs(
  calls: ReadonlyArray<ReadonlyArray<unknown>>,
  routeFragment: string,
): string | null {
  const pattern = new RegExp(`${routeFragment}\\?token=([^\\s]+)`);
  for (let i = calls.length - 1; i >= 0; i -= 1) {
    const line = calls[i]?.map((arg) => String(arg)).join(" ") ?? "";
    const match = pattern.exec(line);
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

describe("auth API routes end-to-end", () => {
  const testEmail = `test.auth.${randomUUID()}@demo.momhaven.test`;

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

  it("handles registration, email verification, login, session checks, password reset, and logout", async () => {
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

      // 2. Registration with valid DEMO_INVITE_CODE succeeds (201)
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
      expect(registerRes.status).toBe(201);

      const verifyToken = extractTokenFromLogs(
        consoleSpy.mock.calls,
        "/verify-email",
      );
      expect(verifyToken).not.toBeNull();
      if (!verifyToken) {
        return;
      }

      // 3. Re-registering same email returns neutral 200 without leaking existence
      const duplicateRegisterRes = await registerPost(
        jsonRequest("/api/auth/register", {
          fullName: "Another Name",
          dateOfBirth: "1996-05-14",
          email: testEmail,
          password: initialPassword,
          inviteCode: effectiveInviteCode,
        }),
      );
      expect(duplicateRegisterRes.status).toBe(200);
      const duplicateJson = (await duplicateRegisterRes.json()) as {
        data: { message: string };
      };
      expect(duplicateJson.data.message).toContain(
        "If your details can be registered",
      );

      // 4. Logging in before email verification fails with neutral 401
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

      // 5. Verifying email succeeds (200)
      const verifyRes = await verifyEmailPost(
        jsonRequest("/api/auth/verify-email", { token: verifyToken }),
      );
      expect(verifyRes.status).toBe(200);
      const verifyJson = (await verifyRes.json()) as {
        data: { verified: boolean };
      };
      expect(verifyJson.data.verified).toBe(true);

      // 6. Logging in after verification returns 200 and sets HttpOnly cookie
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

      // 7. GET /api/auth/me with cookie returns MOTHER; without cookie returns 401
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

      // 8. Request password reset & confirm -> updates password and revokes earlier session
      const resetReqRes = await resetRequestPost(
        jsonRequest("/api/auth/password-reset/request", { email: testEmail }),
      );
      expect(resetReqRes.status).toBe(200);

      const resetToken = extractTokenFromLogs(
        consoleSpy.mock.calls,
        "/reset-password",
      );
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

      // 9. Logout revokes the active session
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
  }, 30_000);
});
