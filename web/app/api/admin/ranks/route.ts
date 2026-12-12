import { isDatabaseConfigured } from "@/lib/db";
import {
  createAssociation,
  createRank,
  createRankStaff,
  createTaxiRoute,
  getRankDirectory,
  rankSalesOpen,
  saveRouteServiceDay,
  setRankSales,
} from "@/lib/db/ranks";
import { parseAssociation, parseRank, parseRoute, parseServiceDay, parseStaff } from "@/lib/rank-input";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FAILURES: Record<string, { status: number; error: string }> = {
  NOT_FOUND: { status: 404, error: "That association or rank no longer exists" },
  ASSOCIATION_EXISTS: { status: 409, error: "An association with this name already exists" },
  ROUTE_EXISTS: { status: 409, error: "This rank already has a route to that town" },
  STAFF_EXISTS: { status: 409, error: "This email is already a marshal" },
  SAME_CITY: { status: 400, error: "The destination must be a different town from the rank's" },
};

/** Associations with their ranks, routes and marshals, and whether taxi seats are on sale. */
export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }
  try {
    const [associations, open] = await Promise.all([getRankDirectory(), rankSalesOpen()]);
    return Response.json({ associations, sales: { open } }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Rank directory failed", error);
    return Response.json({ error: "Unable to load ranks" }, { status: 500 });
  }
}

/**
 * Adds one thing: POST { kind: "association" | "rank" | "route" | "staff", …its fields }.
 * Also { kind: "service-day", routeId, date, taxis | closed, note } to set one date apart from a
 * route's normal day, and { kind: "sales", open } to turn taxi seat sales on or off everywhere.
 */
export async function POST(request: Request) {
  if (!isDatabaseConfigured()) {
    return Response.json({ error: "Database is not configured" }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object") return Response.json({ error: "Invalid details" }, { status: 400 });

  try {
    switch (body.kind) {
      case "association": {
        const parsed = parseAssociation(body);
        if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
        return Response.json({ association: await createAssociation(parsed.value) }, { status: 201 });
      }
      case "rank": {
        const parsed = parseRank(body);
        if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
        return Response.json({ rank: await createRank(parsed.value) }, { status: 201 });
      }
      case "route": {
        const parsed = parseRoute(body);
        if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
        return Response.json({ route: await createTaxiRoute(parsed.value) }, { status: 201 });
      }
      case "staff": {
        const parsed = parseStaff(body);
        if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
        return Response.json({ staff: await createRankStaff(parsed.value) }, { status: 201 });
      }
      case "service-day": {
        const parsed = parseServiceDay(body);
        if ("error" in parsed) return Response.json({ error: parsed.error }, { status: 400 });
        return Response.json({ serviceDay: await saveRouteServiceDay(parsed.value) }, { status: 201 });
      }
      case "sales": {
        if (typeof body.open !== "boolean") return Response.json({ error: "Choose on or off" }, { status: 400 });
        return Response.json({ sales: await setRankSales(body.open) });
      }
      default:
        return Response.json({ error: "Choose what to add" }, { status: 400 });
    }
  } catch (error) {
    const failure = FAILURES[error instanceof Error ? error.message : ""];
    if (failure) return Response.json({ error: failure.error }, { status: failure.status });
    console.error("Rank setup failed", error);
    return Response.json({ error: "Unable to save" }, { status: 500 });
  }
}
