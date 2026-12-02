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
import { hashToken } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

const RATE_WINDOW_MS = 60_000;

const verifyEmailSchema = z.object({
  token: z.string().trim().min(1, "Verification token is required."),
});

const INVALID_TOKEN_MESSAGE = "This verification link is invalid or has expired.";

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
    key: `auth:verify-email:ip:${clientIp}`,
    limit: 15,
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

  const parsed = verifyEmailSchema.safeParse(body);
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
    authToken.purpose !== AuthTokenPurpose.EMAIL_VERIFY ||
    authToken.usedAt !== null ||
    authToken.expiresAt.getTime() <= now.getTime()
  ) {
    return jsonError("INVALID_TOKEN", INVALID_TOKEN_MESSAGE, 400);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const verified = await runAuditedTransaction(async (tx) => {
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
        data: { emailVerifiedAt: now },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: authToken.user.id,
          actorRole: authToken.user.role,
          actionType: "EMAIL_VERIFY",
          targetType: "USER_ACCOUNT",
          targetId: authToken.user.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return true;
    });

    if (!verified) {
      return jsonError("INVALID_TOKEN", INVALID_TOKEN_MESSAGE, 400);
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

  return jsonOk({ verified: true });
}
