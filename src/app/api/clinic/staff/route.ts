import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";
import { prisma } from "@/lib/prisma";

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
