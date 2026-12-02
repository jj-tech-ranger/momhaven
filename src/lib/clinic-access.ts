import {
  GrantState,
  GrantTargetType,
  RelationshipState,
} from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

export { SHARING_NOTICE_VERSION } from "@/lib/consent";

export const NEUTRAL_NOTIFICATIONS = {
  N_1: (clinicName: string): string =>
    `${clinicName} approved your connection request. You can now choose whether to share a record.`,
  N_2: (clinicName: string): string =>
    `${clinicName} did not approve your connection request. Your personal records are unaffected.`,
  N_3: (clinicName: string): string =>
    `Your connection with ${clinicName} has ended. Clinic access to shared records has stopped.`,
} as const;

export interface ActiveClinicGrantResult {
  grantId: string;
  relationshipId: string;
  motherId: string;
}

export async function assertActiveClinicGrant(params: {
  clinicId: string;
  targetType: GrantTargetType;
  targetId: string;
}): Promise<ActiveClinicGrantResult | null> {
  const targetFilter =
    params.targetType === GrantTargetType.PREGNANCY
      ? { pregnancyId: params.targetId }
      : { childId: params.targetId };

  const grant = await prisma.recordAccessGrant.findFirst({
    where: {
      clinicId: params.clinicId,
      targetType: params.targetType,
      currentState: GrantState.ACTIVE,
      ...targetFilter,
      relationship: {
        currentState: RelationshipState.APPROVED,
      },
    },
    select: {
      id: true,
      relationshipId: true,
      motherId: true,
    },
  });

  if (!grant) {
    return null;
  }

  return {
    grantId: grant.id,
    relationshipId: grant.relationshipId,
    motherId: grant.motherId,
  };
}
