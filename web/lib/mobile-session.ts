import { isDatabaseConfigured } from "@/lib/db";
import { getMobileSessionCookie, getPassengerSession } from "@/lib/passenger-auth";

/**
 * The signed-in app user's email for a mobile API route, or the error response to send back
 * (not signed in, or the server is missing its auth or database settings).
 */
export async function requireMobileUser(request: Request): Promise<{ email: string } | { response: Response }> {
  const auth = await getPassengerSession(getMobileSessionCookie(request));

  if (auth.status === "unconfigured") {
    return { response: Response.json({ error: "Passenger authentication is not configured" }, { status: 503 }) };
  }
  if (auth.status !== "authenticated" || !auth.user.email) {
    return { response: Response.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  if (!isDatabaseConfigured()) {
    return { response: Response.json({ error: "Database is not configured" }, { status: 503 }) };
  }
  return { email: auth.user.email };
}
