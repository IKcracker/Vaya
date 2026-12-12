import { isDatabaseConfigured } from "@/lib/db";
import { getPublicRanks } from "@/lib/db/ranks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The taxi ranks passengers can travel from, each with the towns its taxis go to and pass. */
export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  try {
    const ranks = await getPublicRanks();
    return Response.json({ ranks }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Listing taxi ranks failed", error);
    return Response.json({ error: "Unable to list taxi ranks" }, { status: 500 });
  }
}
