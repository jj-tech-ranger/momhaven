import { z } from "zod";
import { UserRole } from "@/generated/prisma/client";
import { jsonError, jsonOk, zodFieldErrors } from "@/lib/api";
import { requireAuth, verifySameOrigin } from "@/lib/auth-guard";
import { systemClock } from "@/lib/clock";
import { prisma } from "@/lib/prisma";

const markReadSchema = z.object({
  notificationId: z.string().uuid("Notification ID is required."),
});

export async function GET(request: Request) {
  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  const rows = await prisma.inAppNotification.findMany({
    where: { userId: auth.user.userId },
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  const notifications = rows.map((row) => ({
    id: row.id,
    templateCode: row.templateCode,
    clinicName: row.clinicName,
    messageText: row.messageText,
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  }));

  return jsonOk({ notifications });
}

export async function PATCH(request: Request) {
  if (!verifySameOrigin(request)) {
    return jsonError(
      "FORBIDDEN_ORIGIN",
      "This request could not be processed.",
      403,
    );
  }

  const auth = await requireAuth(request, [UserRole.MOTHER]);
  if (!auth.ok) {
    return auth.response;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("INVALID_JSON", "Please provide a valid request body.", 400);
  }

  const parsed = markReadSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError(
      "VALIDATION_ERROR",
      "Please check the highlighted fields.",
      400,
      zodFieldErrors(parsed.error),
    );
  }

  const now = systemClock.now();
  const updated = await prisma.inAppNotification.updateMany({
    where: {
      id: parsed.data.notificationId,
      userId: auth.user.userId,
    },
    data: {
      readAt: now,
    },
  });

  if (updated.count === 0) {
    return jsonError("NOT_FOUND", "This notification is not available.", 404);
  }

  return jsonOk({ read: true });
}
