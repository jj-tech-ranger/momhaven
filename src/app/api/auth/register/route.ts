import { z } from "zod";
import {
  AuditOutcome,
  AuthTokenPurpose,
  Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { verifySameOrigin } from "@/lib/auth-guard";
import { systemClock, todayInNairobi } from "@/lib/clock";
import { generateOpaqueToken, hashPassword, hashToken } from "@/lib/crypto";
import { buildVerificationEmail, sendNeutralEmail } from "@/lib/email";
import { prisma } from "@/lib/prisma";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";

const VERIFICATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 60_000;
const NEUTRAL_REGISTRATION_MESSAGE =
  "If your details are eligible, a verification email has been sent. Please check your inbox.";

function isValidCalendarDate(dateString: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) {
    return false;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));

  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

const registerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Enter your full name.")
    .max(120, "Full name must be 120 characters or fewer."),
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date (YYYY-MM-DD).")
    .refine(isValidCalendarDate, "Enter a valid calendar date.")
    .refine(
      (value) => value <= todayInNairobi(),
      "Date of birth cannot be in the future.",
    ),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  phone: z
    .string()
    .trim()
    .max(40, "Phone number is too long.")
    .optional()
    .nullable()
    .transform((value) => (value && value.length > 0 ? value : null)),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  inviteCode: z.string().trim().optional(),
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
    key: `auth:register:ip:${clientIp}`,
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

  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const { fullName, dateOfBirth, email, phone, password, inviteCode } =
    parsed.data;

  const emailLimit = checkRateLimit({
    key: `auth:register:email:${email}`,
    limit: 5,
    windowMs: RATE_WINDOW_MS,
  });
  if (!emailLimit.allowed) {
    return rateLimitExceededResponse(emailLimit.retryAfterSeconds);
  }

  if (process.env.SYNTHETIC_MODE === "true") {
    const expectedInviteCode = process.env.DEMO_INVITE_CODE?.trim() ?? "";
    if (
      expectedInviteCode.length === 0 ||
      !inviteCode ||
      inviteCode !== expectedInviteCode
    ) {
      return jsonError(
        "INVALID_INVITE_CODE",
        "A valid invitation code is required.",
        400,
        { inviteCode: ["Enter a valid invitation code."] },
      );
    }
  }

  const existingUser = await prisma.userAccount.findUnique({
    where: { email },
    select: { id: true },
  });

  if (existingUser) {
    return jsonOk({ message: NEUTRAL_REGISTRATION_MESSAGE });
  }

  const passwordHash = await hashPassword(password);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const now = systemClock.now();
  const expiresAt = new Date(now.getTime() + VERIFICATION_TOKEN_TTL_MS);
  const dateOfBirthValue = new Date(`${dateOfBirth}T00:00:00.000Z`);
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    await runAuditedTransaction(async (tx) => {
      const user = await tx.userAccount.create({
        data: {
          email,
          passwordHash,
          role: UserRole.MOTHER,
          emailVerifiedAt: null,
          isActive: true,
        },
      });

      const mother = await tx.mother.create({
        data: {
          userId: user.id,
          fullName,
          dateOfBirth: dateOfBirthValue,
          phone,
        },
      });

      await tx.reminderPreference.create({
        data: {
          motherId: mother.id,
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
          actorRole: UserRole.MOTHER,
          actionType: "MOTHER_REGISTER",
          targetType: "USER_ACCOUNT",
          targetId: user.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonOk({ message: NEUTRAL_REGISTRATION_MESSAGE });
    }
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
    to: email,
    ...buildVerificationEmail(verifyUrl),
  });

  return jsonOk({ message: NEUTRAL_REGISTRATION_MESSAGE });
}
