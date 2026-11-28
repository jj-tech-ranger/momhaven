import "dotenv/config";
import { afterAll, describe, expect, it } from "vitest";
import { AuditOutcome, UserRole } from "@/generated/prisma/client";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import {
  type Clock,
  formatNairobiDate,
  todayInNairobi,
} from "@/lib/clock";
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from "@/lib/crypto";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  getSessionUser,
  revokeSessionByToken,
} from "@/lib/session";

function fixedClock(isoOrMs: string | number): Clock {
  const timestamp =
    typeof isoOrMs === "string" ? Date.parse(isoOrMs) : isoOrMs;
  return {
    now: () => new Date(timestamp),
  };
}

describe("core crypto, clock, session, and audit helpers", () => {
  const createdSessionTokenHashes: string[] = [];

  afterAll(async () => {
    if (createdSessionTokenHashes.length > 0) {
      await prisma.userSession.deleteMany({
        where: {
          tokenHash: { in: createdSessionTokenHashes },
        },
      });
    }
    await prisma.$disconnect();
  });

  it("hashes and verifies passwords with bcrypt and produces deterministic SHA-256 token digests", async () => {
    const hash = await hashPassword("SyntheticPass2026!");
    expect(hash).not.toBe("SyntheticPass2026!");
    expect(hash.startsWith("$2")).toBe(true);

    await expect(verifyPassword("SyntheticPass2026!", hash)).resolves.toBe(true);
    await expect(verifyPassword("WrongPassword2026!", hash)).resolves.toBe(
      false,
    );

    const tokenA = generateOpaqueToken();
    const tokenB = generateOpaqueToken();
    expect(tokenA).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenB).toMatch(/^[a-f0-9]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    const digestA1 = hashToken(tokenA);
    const digestA2 = hashToken(tokenA);
    expect(digestA1).toMatch(/^[a-f0-9]{64}$/);
    expect(digestA1).toBe(digestA2);
    expect(digestA1).not.toBe(hashToken(tokenB));
  });

  it("formats Africa/Nairobi dates deterministically across midnight boundaries", () => {
    // 20:59:59Z is 23:59:59 EAT (same date)
    expect(
      todayInNairobi(fixedClock("2026-11-28T20:59:59.000Z")),
    ).toBe("2026-11-28");

    // 21:00:00Z is 00:00:00 EAT (next date)
    expect(formatNairobiDate(new Date("2026-11-28T21:00:00.000Z"))).toBe(
      "2026-11-29",
    );
  });

  it("manages staff session lifecycle, 30-minute idle timeout, and immediate revocation", async () => {
    const seededWorker = await prisma.userAccount.findUnique({
      where: { email: "nurse.amina@demo.momhaven.test" },
      include: { clinicStaffIdentity: true },
    });

    expect(seededWorker).not.toBeNull();
    expect(seededWorker?.clinicStaffIdentity).not.toBeNull();
    if (!seededWorker || !seededWorker.clinicStaffIdentity) {
      return;
    }

    const baseTime = Date.now();
    const firstSession = await createSession(
      seededWorker.id,
      fixedClock(baseTime),
    );
    const firstTokenHash = hashToken(firstSession.rawToken);
    createdSessionTokenHashes.push(firstTokenHash);

    // Active within 30-minute idle window
    const fiveMinutesLater = baseTime + 5 * 60 * 1000;
    const authenticated = await getSessionUser(
      firstSession.rawToken,
      fixedClock(fiveMinutesLater),
    );

    expect(authenticated).not.toBeNull();
    expect(authenticated?.userId).toBe(seededWorker.id);
    expect(authenticated?.email).toBe(seededWorker.email);
    expect(authenticated?.role).toBe(UserRole.HEALTHCARE_WORKER);
    expect(authenticated?.motherId).toBeNull();
    expect(authenticated?.clinicId).toBe(
      seededWorker.clinicStaffIdentity.clinicId,
    );
    expect(authenticated?.staffId).toBe(seededWorker.clinicStaffIdentity.id);
    expect(authenticated?.isDesignatedVerifier).toBe(true);

    // Advancing 31 minutes past lastActiveAt rejects and revokes staff session
    const thirtyOneMinutesPastLastActive = fiveMinutesLater + 31 * 60 * 1000;
    const expiredByIdle = await getSessionUser(
      firstSession.rawToken,
      fixedClock(thirtyOneMinutesPastLastActive),
    );
    expect(expiredByIdle).toBeNull();

    const storedFirstSession = await prisma.userSession.findUnique({
      where: { tokenHash: firstTokenHash },
    });
    expect(storedFirstSession?.revokedAt).not.toBeNull();

    // Explicit revocation causes immediate rejection
    const secondSession = await createSession(
      seededWorker.id,
      fixedClock(baseTime),
    );
    const secondTokenHash = hashToken(secondSession.rawToken);
    createdSessionTokenHashes.push(secondTokenHash);

    const activeSecond = await getSessionUser(
      secondSession.rawToken,
      fixedClock(baseTime + 60 * 1000),
    );
    expect(activeSecond?.userId).toBe(seededWorker.id);

    await revokeSessionByToken(
      secondSession.rawToken,
      fixedClock(baseTime + 2 * 60 * 1000),
    );

    const afterRevoke = await getSessionUser(
      secondSession.rawToken,
      fixedClock(baseTime + 3 * 60 * 1000),
    );
    expect(afterRevoke).toBeNull();
  }, 15_000);

  it("rolls back the entire transaction when writeAuditEvent triggers the guarded fault switch", async () => {
    const seededWorker = await prisma.userAccount.findUnique({
      where: { email: "nurse.amina@demo.momhaven.test" },
      include: { clinicStaffIdentity: true },
    });

    expect(seededWorker).not.toBeNull();
    if (!seededWorker) {
      return;
    }

    const originalSyntheticMode = process.env.SYNTHETIC_MODE;
    const originalFaultSecret = process.env.TEST_FAULT_SECRET;
    const effectiveFaultSecret =
      originalFaultSecret && originalFaultSecret.length > 0
        ? originalFaultSecret
        : "synthetic-test-fault-secret";

    const rollbackTokenHash = hashToken(generateOpaqueToken());
    createdSessionTokenHashes.push(rollbackTokenHash);

    process.env.SYNTHETIC_MODE = "true";
    process.env.TEST_FAULT_SECRET = effectiveFaultSecret;

    try {
      await expect(
        runAuditedTransaction(async (tx) => {
          await tx.userSession.create({
            data: {
              userId: seededWorker.id,
              tokenHash: rollbackTokenHash,
              expiresAt: new Date(Date.now() + 60 * 60 * 1000),
            },
          });

          await writeAuditEvent(
            tx,
            {
              actorUserId: seededWorker.id,
              clinicId: seededWorker.clinicStaffIdentity?.clinicId ?? null,
              actorRole: seededWorker.role,
              actionType: "FAULT_ROLLBACK_TEST",
              targetType: "USER_SESSION",
              outcome: AuditOutcome.FAILED,
            },
            effectiveFaultSecret,
          );
        }),
      ).rejects.toThrow(AuditWriteError);

      const leakedSession = await prisma.userSession.findUnique({
        where: { tokenHash: rollbackTokenHash },
      });
      expect(leakedSession).toBeNull();
    } finally {
      if (originalSyntheticMode === undefined) {
        delete process.env.SYNTHETIC_MODE;
      } else {
        process.env.SYNTHETIC_MODE = originalSyntheticMode;
      }

      if (originalFaultSecret === undefined) {
        delete process.env.TEST_FAULT_SECRET;
      } else {
        process.env.TEST_FAULT_SECRET = originalFaultSecret;
      }
    }
  }, 15_000);
});
