import { googlePlacesEnabled, parseCoordinate, parseSessionToken, suggestPlaces } from "@/lib/maps/google-places";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Place suggestions while someone types a town: GET /api/public/places?q=polok&session=…&lat=…&lng=…
 * `enabled: false` tells the app to use its own town list (no Google key on this server).
 */
export async function GET(request: Request) {
  if (!googlePlacesEnabled()) {
    return Response.json({ enabled: false, suggestions: [] }, { headers: NO_STORE });
  }

  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim().slice(0, 80) ?? "";

  if (query.length < 2) {
    return Response.json({ enabled: true, suggestions: [] }, { headers: NO_STORE });
  }

  if (!allowRequest(request, "places", 90)) {
    return Response.json({ error: "Too many searches. Try again in a minute." }, { status: 429, headers: NO_STORE });
  }

  try {
    const suggestions = await suggestPlaces({
      query,
      sessionToken: parseSessionToken(url.searchParams.get("session")),
      near: parseCoordinate(url.searchParams.get("lat"), url.searchParams.get("lng")),
    });
    return Response.json({ enabled: true, suggestions: suggestions ?? [] }, { headers: NO_STORE });
  } catch (error) {
    console.error("Place suggestions failed", error);
    return Response.json({ error: "Place suggestions are not available right now" }, { status: 502, headers: NO_STORE });
  }
}
