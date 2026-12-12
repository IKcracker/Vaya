import { getMarshalDashboard, getRankStaffProfile, openMarshalLoad } from "@/lib/db/ranks";
import { requireMobileUser } from "@/lib/mobile-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * The signed-in marshal's rank for a day: GET /api/mobile/marshal?date=2026-12-12 (today by default).
 * `marshal: null` means this person does not run a rank, so the app hides the marshal screens.
 */
export async function GET(request: Request) {
  const auth = await requireMobileUser(request);
  if ("response" in auth) return auth.response;

  const search = new URL(request.url).searchParams;
  const date = search.get("date") ?? undefined;

  try {
    // ?summary=1 only says whether this person runs a rank, for the app's profile screen.
    if (search.get("summary") === "1") {
      return Response.json({ marshal: await getRankStaffProfile(auth.email) }, { headers: NO_STORE });
    }
    const dashboard = await getMarshalDashboard(auth.email, date);
    return Response.json(dashboard ?? { marshal: null, date: null, routes: [] }, { headers: NO_STORE });
  } catch (error) {
    console.error("Marshal dashboard failed", error);
    return Response.json({ error: "Unable to load your rank" }, { status: 500, headers: NO_STORE });
  }
}

/** Opens a taxi for people at the rank now: POST { routeId }. */
export async function POST(request: Request) {
  const auth = await requireMobileUser(request);
  if ("response" in auth) return auth.response;

  const body = await request.json().catch(() => null);
  const routeId = typeof body?.routeId === "string" ? body.routeId.trim() : "";
  if (!routeId) return Response.json({ error: "Choose a route" }, { status: 400, headers: NO_STORE });

  try {
    const load = await openMarshalLoad(auth.email, routeId);
    return Response.json({ load }, { status: load.created ? 201 : 200, headers: NO_STORE });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "NOT_MARSHAL") {
      return Response.json({ error: "Your account is not set up as a rank marshal" }, { status: 403, headers: NO_STORE });
    }
    if (code === "ROUTE_NOT_FOUND") {
      return Response.json({ error: "This route is not one of yours" }, { status: 404, headers: NO_STORE });
    }
    console.error("Opening a taxi failed", error);
    return Response.json({ error: "Unable to open a taxi" }, { status: 500, headers: NO_STORE });
  }
}
