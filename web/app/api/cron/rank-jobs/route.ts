import { isDatabaseConfigured } from "@/lib/db";
import { completeArrivedLoads, expireDueHolds } from "@/lib/db/ranks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Housekeeping for taxi ranks, for a scheduler to call every minute or so: releases seats whose
 * hold has run out and closes trips that should have arrived. The same work also runs whenever
 * someone searches, opens a ticket or opens a rank screen, so a missed run delays nothing for
 * long. Both jobs are safe to run twice at once.
 *
 * The caller must send `Authorization: Bearer <CRON_SECRET>`; Vercel Cron does this by itself when
 * the CRON_SECRET environment variable is set.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  try {
    const expired = await expireDueHolds(500);
    const closed = await completeArrivedLoads();
    return Response.json({ expired, closed }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Rank jobs failed", error);
    return Response.json({ error: "Rank jobs failed" }, { status: 500 });
  }
}
