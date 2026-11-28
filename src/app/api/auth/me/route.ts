import { jsonOk } from "@/lib/api";
import { requireAuth } from "@/lib/auth-guard";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (!auth.ok) {
    return auth.response;
  }

  const { user } = auth;

  return jsonOk({
    user: {
      userId: user.userId,
      email: user.email,
      role: user.role,
      motherId: user.motherId,
      clinicId: user.clinicId,
      staffId: user.staffId,
      isDesignatedVerifier: user.isDesignatedVerifier,
    },
  });
}
