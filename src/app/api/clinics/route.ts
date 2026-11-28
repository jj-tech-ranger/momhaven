import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const motherId = auth.user.motherId;
  if (!motherId) {
    return jsonError("FORBIDDEN", "This page or record is not available.", 403);
  }

  const [facilities, relationships] = await Promise.all([
    prisma.clinicFacility.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        kmhfrCode: true,
        locationSummary: true,
      },
    }),
    prisma.clinicRelationship.findMany({
      where: { motherId },
      orderBy: { requestedAt: "desc" },
      select: {
        id: true,
        clinicId: true,
        currentState: true,
        requestedAt: true,
        decidedAt: true,
      },
    }),
  ]);

  const latestByClinicId = new Map<
    string,
    {
      relationshipId: string;
      currentState: string;
      requestedAt: string;
      decidedAt: string | null;
    }
  >();

  for (const rel of relationships) {
    if (!latestByClinicId.has(rel.clinicId)) {
      latestByClinicId.set(rel.clinicId, {
        relationshipId: rel.id,
        currentState: rel.currentState,
        requestedAt: rel.requestedAt.toISOString(),
        decidedAt: rel.decidedAt ? rel.decidedAt.toISOString() : null,
      });
    }
  }

  const clinics = facilities.map((facility) => ({
    id: facility.id,
    name: facility.name,
    kmhfrCode: facility.kmhfrCode,
    locationSummary: facility.locationSummary,
    latestRelationship: latestByClinicId.get(facility.id) ?? null,
  }));

  return jsonOk({ clinics });
}
