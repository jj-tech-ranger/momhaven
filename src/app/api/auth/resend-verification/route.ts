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
import { generateOpaqueToken, hashToken } from "@/lib/crypto";
import { buildVerificationEmail, sendNeutralEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const NEUTRAL_RESEND_MESSAGE =
  "If an unverified account matches that email, a verification email has been sent. Please check your inbox.";

const resendVerificationSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
});

function resolveAppBaseUrl(request: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured.length > 0) {
    return configured.replace(/\/$/, "");
  }

  return new URL(request.url).origin.replace(/\/$/, "");
}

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
    key: `auth:resend-verify:ip:${clientIp}`,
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

  const parsed = resendVerificationSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { email } = parsed.data;

  const emailLimit = checkRateLimit({
    key: `auth:resend-verify:email:${email}`,
    limit: 3,
    windowMs: RATE_WINDOW_MS,
  });
  if (!emailLimit.allowed) {
    return rateLimitExceededResponse(emailLimit.retryAfterSeconds);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  const user = await prisma.userAccount.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      emailVerifiedAt: true,
    },
  });

  if (user && user.isActive && user.emailVerifiedAt === null) {
    const rawToken = generateOpaqueToken();
    const tokenHash = hashToken(rawToken);
    const now = systemClock.now();
    const expiresAt = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS);

    try {
      await runAuditedTransaction(async (tx) => {
        await tx.authToken.updateMany({
          where: {
            userId: user.id,
            purpose: AuthTokenPurpose.EMAIL_VERIFY,
            usedAt: null,
          },
          data: {
            usedAt: now,
          },
        });

        await tx.authToken.create({
          data: {
            userId: user.id,
            tokenHash,
            purpose: AuthTokenPurpose.EMAIL_VERIFY,
            expiresAt,
          },
        });

        await writeAuditEvent(
          tx,
          {
            actorUserId: user.id,
            actorRole: user.role,
            actionType: "EMAIL_VERIFY_RESEND",
            targetType: "USER_ACCOUNT",
            targetId: user.id,
            outcome: AuditOutcome.SUCCESS,
          },
          faultHeader,
        );
      });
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

    const verifyUrl = `${resolveAppBaseUrl(request)}/verify-email?token=${encodeURIComponent(rawToken)}`;
    await sendNeutralEmail({
      to: user.email,
      ...buildVerificationEmail(verifyUrl),
    });
  }

  return jsonOk({ message: NEUTRAL_RESEND_MESSAGE });
}
