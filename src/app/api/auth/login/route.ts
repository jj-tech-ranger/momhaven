import { z } from "zod";
import { AuditOutcome, UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { verifySameOrigin } from "@/lib/auth-guard";
import { verifyPassword } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import {
  buildSessionCookie,
  createSession,
  revokeSessionByToken,
} from "@/lib/session";

const RATE_WINDOW_MS = 60_000;

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const INVALID_CREDENTIALS_MESSAGE =
  "We could not sign you in with those details.";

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
    key: `auth:login:ip:${clientIp}`,
    limit: 20,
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

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { email, password } = parsed.data;
  const emailLimit = checkRateLimit({
    key: `auth:login:email:${email}`,
    limit: 8,
    windowMs: RATE_WINDOW_MS,
  });
  if (!emailLimit.allowed) {
    return rateLimitExceededResponse(emailLimit.retryAfterSeconds);
  }

  const faultHeader = request.headers.get("x-test-fault-secret");

  const user = await prisma.userAccount.findUnique({
    where: { email },
    include: {
      clinicFacility: true,
      clinicStaffIdentity: true,
    },
  });

  if (!user) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: null,
            actionType: "LOGIN",
            targetType: "USER_ACCOUNT",
            outcome: AuditOutcome.DENIED,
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

    return jsonError("INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE, 401);
  }

  let clinicId: string | null = null;
  if (user.role === UserRole.CLINIC_ACCOUNT_HOLDER) {
    clinicId = user.clinicFacility?.id ?? null;
  } else if (user.role === UserRole.HEALTHCARE_WORKER) {
    clinicId = user.clinicStaffIdentity?.clinicId ?? null;
  }

  const passwordValid = await verifyPassword(password, user.passwordHash);
  const staffInactiveOrRemoved =
    user.role === UserRole.HEALTHCARE_WORKER &&
    (!user.clinicStaffIdentity ||
      !user.clinicStaffIdentity.isActive ||
      user.clinicStaffIdentity.removedAt !== null);

  if (
    !passwordValid ||
    !user.isActive ||
    user.emailVerifiedAt === null ||
    staffInactiveOrRemoved
  ) {
    try {
      await runAuditedTransaction(async (tx) => {
        await writeAuditEvent(
          tx,
          {
            actorUserId: user.id,
            actorRole: user.role,
            clinicId,
            actionType: "LOGIN",
            targetType: "USER_ACCOUNT",
            targetId: user.id,
            outcome: AuditOutcome.DENIED,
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

    return jsonError("INVALID_CREDENTIALS", INVALID_CREDENTIALS_MESSAGE, 401);
  }

  const { rawToken, expiresAt } = await createSession(user.id);

  try {
    await runAuditedTransaction(async (tx) => {
      await writeAuditEvent(
        tx,
        {
          actorUserId: user.id,
          actorRole: user.role,
          clinicId,
          actionType: "LOGIN",
          targetType: "USER_SESSION",
          targetId: user.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );
    });
  } catch (error: unknown) {
    await revokeSessionByToken(rawToken);
    if (error instanceof AuditWriteError) {
      return jsonError(
        "INTERNAL_ERROR",
        "We could not complete your request right now.",
        500,
      );
    }
    throw error;
  }

  const response = jsonOk({
    user: {
      userId: user.id,
      email: user.email,
      role: user.role,
    },
  });
  response.cookies.set(buildSessionCookie(rawToken, expiresAt));

  return response;
}
