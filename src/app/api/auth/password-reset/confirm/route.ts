import { z } from "zod";
import { AuditOutcome, AuthTokenPurpose } from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import { hashPassword, hashToken } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import { buildClearSessionCookie } from "@/lib/session";

const RATE_WINDOW_MS = 60_000;

const passwordResetConfirmSchema = z.object({
  token: z.string().trim().min(1, "Reset token is required."),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
});

const INVALID_RESET_TOKEN_MESSAGE =
  "This reset link is invalid or has expired.";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const clientIp = getClientIp(request);
  const ipLimit = checkRateLimit({
    key: `auth:pw-reset-confirm:ip:${clientIp}`,
    limit: 10,
    windowMs: RATE_WINDOW_MS,
  });
  if (!ipLimit.allowed) {
    return rateLimitExceededResponse(ipLimit.retryAfterSeconds);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = passwordResetConfirmSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const now = systemClock.now();
  const tokenHash = hashToken(parsed.data.token);
  const authToken = await prisma.authToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (
    !authToken ||
    authToken.purpose !== AuthTokenPurpose.PASSWORD_RESET ||
    authToken.usedAt !== null ||
    authToken.expiresAt.getTime() <= now.getTime() ||
    !authToken.user.isActive
  ) {
    return jsonError("INVALID_TOKEN", INVALID_RESET_TOKEN_MESSAGE, 400);
  }

  const newPasswordHash = await hashPassword(parsed.data.newPassword);
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const resetCompleted = await runAuditedTransaction(async (tx) => {
      const consumed = await tx.authToken.updateMany({
        where: {
          id: authToken.id,
          usedAt: null,
        },
        data: {
          usedAt: now,
        },
      });

      if (consumed.count === 0) {
        return false;
      }

      await tx.userAccount.update({
        where: { id: authToken.userId },
        data: { passwordHash: newPasswordHash },
      });

      await tx.userSession.updateMany({
        where: {
          userId: authToken.userId,
          revokedAt: null,
        },
        data: {
          revokedAt: now,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: authToken.user.id,
          actorRole: authToken.user.role,
          actionType: "PASSWORD_RESET_CONFIRM",
          targetType: "USER_ACCOUNT",
          targetId: authToken.user.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return true;
    });

    if (!resetCompleted) {
      return jsonError("INVALID_TOKEN", INVALID_RESET_TOKEN_MESSAGE, 400);
    }
  } catch (error: unknown) {
    if (error instanceof AuditWriteError) {
      return jsonError(
        "INTERNAL_ERROR",
        "We could not complete your request right now.",
        500,
      );
    }
    throw error;
  }

  const response = jsonOk({ reset: true });
  response.cookies.set(buildClearSessionCookie());

  return response;
}
