import { cookies } from "next/headers";
import {
  type AuthenticatedUser,
  getSessionUser,
  SESSION_COOKIE_NAME,
} from "@/lib/session";

export async function getServerSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!rawToken) {
    return null;
  }

  return getSessionUser(rawToken);
}
