import { AuditOutcome } from "@/generated/prisma/client";
import { jsonError, jsonOk } from "@/lib/api";
import {
  AuditWriteError,
  runAuditedTransaction,
  writeAuditEvent,
} from "@/lib/audit";
import { getRequestSessionToken, verifySameOrigin } from "@/lib/auth-guard";
import {
  buildClearSessionCookie,
  getSessionUser,
  revokeSessionByToken,
} from "@/lib/session";

export async function POST(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const token = getRequestSessionToken(request);
  const faultHeader = request.headers.get("x-test-fault-secret");

  if (token) {
    const user = await getSessionUser(token);
    await revokeSessionByToken(token);

    if (user) {
      try {
        await runAuditedTransaction(async (tx) => {
          await writeAuditEvent(
            tx,
            {
              actorUserId: user.userId,
              actorRole: user.role,
              clinicId: user.clinicId,
              actionType: "LOGOUT",
              targetType: "USER_SESSION",
              targetId: user.userId,
              outcome: AuditOutcome.SUCCESS,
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
    }
  }

  const response = jsonOk({ signedOut: true });
  response.cookies.set(buildClearSessionCookie());

  return response;
}
