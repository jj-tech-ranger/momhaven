import { z } from "zod";
import {
  AuditOutcome,
  Prisma,
  StaffLoginStatus,
  UserRole,
} from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import { hashPassword } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

const createStaffSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Enter the staff member's full name.")
      .max(120, "Full name must be 120 characters or fewer.")
      .optional(),
    displayName: z
      .string()
      .trim()
      .min(2, "Enter the staff member's full name.")
      .max(120, "Full name must be 120 characters or fewer.")
      .optional(),
    professionalTitle: z
      .string()
      .trim()
      .max(80, "Professional title must be 80 characters or fewer.")
      .optional()
      .nullable()
      .transform((value) => (value && value.length > 0 ? value : null)),
    email: z.string().trim().toLowerCase().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer.")
      .optional(),
    temporaryPassword: z
      .string()
      .min(8, "Temporary password must be at least 8 characters.")
      .max(128, "Temporary password must be 128 characters or fewer.")
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (!data.fullName && !data.displayName) {
      ctx.addIssue({
        code: "custom",
        path: ["fullName"],
        message: "Enter the staff member's full name.",
      });
    }
    if (!data.password && !data.temporaryPassword) {
      ctx.addIssue({
        code: "custom",
        path: ["temporaryPassword"],
        message: "Enter a temporary password (at least 8 characters).",
      });
    }
  });

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.CLINIC_ACCOUNT_HOLDER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const rows = await prisma.clinicStaffIdentity.findMany({
    where: { clinicId },
    orderBy: { createdAt: "asc" },
    include: {
      user: {
        select: {
          email: true,
        },
      },
    },
  });

  const staff = rows.map((row) => ({
    id: row.id,
    fullName: row.fullName,
    email: row.user.email,
    isDesignatedVerifier: row.isDesignatedVerifier,
    isActive: row.isActive,
    removedAt: row.removedAt ? row.removedAt.toISOString() : null,
  }));

  return jsonOk({ staff });
}

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.CLINIC_ACCOUNT_HOLDER]);
  if (!auth.ok) {
    return auth.response;
  }

  const clinicId = auth.user.clinicId;
  if (!clinicId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = createStaffSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const baseName = (parsed.data.fullName ?? parsed.data.displayName ?? "").trim();
  const professionalTitle = parsed.data.professionalTitle ?? null;
  const storedFullName = professionalTitle
    ? `${baseName} (${professionalTitle})`
    : baseName;
  const email = parsed.data.email;
  const rawPassword = parsed.data.password ?? parsed.data.temporaryPassword ?? "";

  const existingUser = await prisma.userAccount.findUnique({
    where: { email },
    select: { id: true },
  });
  if (existingUser) {
    return jsonError(
      "EMAIL_ALREADY_EXISTS",
      "An account with this email address already exists.",
      409,
      { email: ["An account with this email address already exists."] },
    );
  }

  const passwordHash = await hashPassword(rawPassword);
  const now = systemClock.now();
  const faultHeader = request.headers.get("x-test-fault-secret");

  try {
    const createdStaff = await runAuditedTransaction(async (tx) => {
      const userAccount = await tx.userAccount.create({
        data: {
          email,
          passwordHash,
          role: UserRole.HEALTHCARE_WORKER,
          emailVerifiedAt: now,
          isActive: true,
        },
      });

      const staffIdentity = await tx.clinicStaffIdentity.create({
        data: {
          userId: userAccount.id,
          clinicId,
          fullName: storedFullName,
          isDesignatedVerifier: false,
          isActive: true,
        },
      });

      await tx.staffLoginStatusHistory.create({
        data: {
          staffId: staffIdentity.id,
          changedByUserId: auth.user.userId,
          status: StaffLoginStatus.ACTIVE,
        },
      });

      await writeAuditEvent(
        tx,
        {
          actorUserId: auth.user.userId,
          actorRole: UserRole.CLINIC_ACCOUNT_HOLDER,
          clinicId,
          actionType: "CLINIC_STAFF_CREATE",
          targetType: "CLINIC_STAFF_IDENTITY",
          targetId: staffIdentity.id,
          outcome: AuditOutcome.SUCCESS,
        },
        faultHeader,
      );

      return {
        id: staffIdentity.id,
        userId: userAccount.id,
        fullName: staffIdentity.fullName,
        displayName: baseName,
        professionalTitle,
        email: userAccount.email,
        isDesignatedVerifier: staffIdentity.isDesignatedVerifier,
        isActive: staffIdentity.isActive,
        removedAt: null,
      };
    });

    return jsonOk({ staff: createdStaff }, { status: 201 });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return jsonError(
        "EMAIL_ALREADY_EXISTS",
        "An account with this email address already exists.",
        409,
        { email: ["An account with this email address already exists."] },
      );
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
}
