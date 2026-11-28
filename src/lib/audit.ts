import type {
  AuditOutcome,
  Prisma,
  UserRole,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export class AuditWriteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AuditWriteError";
  }
}

export type AuditInput = {
  actorUserId?: string | null;
  clinicId?: string | null;
  actorRole?: UserRole | null;
  actionType: string;
  targetType: string;
  targetId?: string | null;
  outcome: AuditOutcome;
};

export async function writeAuditEvent(
  tx: Prisma.TransactionClient,
  input: AuditInput,
  faultHeader?: string | null,
): Promise<void> {
  if (
    process.env.SYNTHETIC_MODE === "true" &&
    Boolean(process.env.TEST_FAULT_SECRET) &&
    faultHeader === process.env.TEST_FAULT_SECRET
  ) {
    throw new AuditWriteError("Simulated audit write failure");
  }

  await tx.auditEvent.create({
    data: {
      actorUserId: input.actorUserId ?? null,
      clinicId: input.clinicId ?? null,
      actorRole: input.actorRole ?? null,
      actionType: input.actionType,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      outcome: input.outcome,
    },
  });
}

export async function runAuditedTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(fn, { maxWait: 10_000, timeout: 20_000 });
}
