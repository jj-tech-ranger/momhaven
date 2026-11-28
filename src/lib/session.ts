import { UserRole } from "@/generated/prisma/client";
import { type Clock, systemClock } from "@/lib/clock";
import { generateOpaqueToken, hashToken } from "@/lib/crypto";
import { prisma } from "@/lib/prisma";

export const SESSION_COOKIE_NAME = "momhaven_session";
export const MOTHER_SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const STAFF_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

export type AuthenticatedUser = {
  sessionId: string;
  userId: string;
  email: string;
  role: UserRole;
  motherId: string | null;
  clinicId: string | null;
  staffId: string | null;
  isDesignatedVerifier: boolean;
};

export interface SessionCookieConfig {
  name: string;
  value: string;
  httpOnly: true;
  sameSite: "lax";
  secure: boolean;
  path: "/";
  expires?: Date;
  maxAge?: number;
}

export async function createSession(
  userId: string,
  clock: Clock = systemClock,
): Promise<{ rawToken: string; expiresAt: Date }> {
  const now = clock.now();
  const expiresAt = new Date(now.getTime() + MOTHER_SESSION_TTL_MS);
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);

  await prisma.userSession.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      lastActiveAt: now,
    },
  });

  return { rawToken, expiresAt };
}

export async function revokeSessionByToken(
  rawToken: string,
  clock: Clock = systemClock,
): Promise<void> {
  const now = clock.now();
  const tokenHash = hashToken(rawToken);

  await prisma.userSession.updateMany({
    where: {
      tokenHash,
      revokedAt: null,
    },
    data: {
      revokedAt: now,
    },
  });
}

export async function revokeAllUserSessions(
  userId: string,
  clock: Clock = systemClock,
): Promise<void> {
  const now = clock.now();

  await prisma.userSession.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: now,
    },
  });
}

export async function getSessionUser(
  rawToken: string | undefined | null,
  clock: Clock = systemClock,
): Promise<AuthenticatedUser | null> {
  if (!rawToken) {
    return null;
  }

  const now = clock.now();
  const tokenHash = hashToken(rawToken);

  const session = await prisma.userSession.findUnique({
    where: { tokenHash },
    include: {
      user: {
        include: {
          mother: true,
          clinicFacility: true,
          clinicStaffIdentity: true,
        },
      },
    },
  });

  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt.getTime() <= now.getTime() ||
    !session.user.isActive
  ) {
    return null;
  }

  const isStaffRole =
    session.user.role === UserRole.CLINIC_ACCOUNT_HOLDER ||
    session.user.role === UserRole.HEALTHCARE_WORKER;

  if (
    isStaffRole &&
    now.getTime() - session.lastActiveAt.getTime() > STAFF_IDLE_TIMEOUT_MS
  ) {
    await prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: now },
    });
    return null;
  }

  const staffIdentity = session.user.clinicStaffIdentity;

  if (session.user.role === UserRole.HEALTHCARE_WORKER) {
    if (
      !staffIdentity ||
      !staffIdentity.isActive ||
      staffIdentity.removedAt !== null
    ) {
      await prisma.userSession.update({
        where: { id: session.id },
        data: { revokedAt: now },
      });
      return null;
    }
  }

  await prisma.userSession.update({
    where: { id: session.id },
    data: { lastActiveAt: now },
  });

  let clinicId: string | null = null;
  if (session.user.role === UserRole.CLINIC_ACCOUNT_HOLDER) {
    clinicId = session.user.clinicFacility?.id ?? null;
  } else if (session.user.role === UserRole.HEALTHCARE_WORKER) {
    clinicId = staffIdentity?.clinicId ?? null;
  }

  return {
    sessionId: session.id,
    userId: session.user.id,
    email: session.user.email,
    role: session.user.role,
    motherId: session.user.mother?.id ?? null,
    clinicId,
    staffId: staffIdentity?.id ?? null,
    isDesignatedVerifier: staffIdentity?.isDesignatedVerifier ?? false,
  };
}

export function buildSessionCookie(
  rawToken: string,
  expiresAt: Date,
): SessionCookieConfig {
  return {
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  };
}

export function buildClearSessionCookie(): SessionCookieConfig {
  return {
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  };
}
