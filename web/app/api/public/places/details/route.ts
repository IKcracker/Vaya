import { googlePlacesEnabled, parseSessionToken, placeDetails } from "@/lib/maps/google-places";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Position and town of a chosen suggestion: GET /api/public/places/details?id=…&session=… */
export async function GET(request: Request) {
  if (!googlePlacesEnabled()) {
    return Response.json({ enabled: false, place: null }, { headers: NO_STORE });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id")?.trim() ?? "";

  if (!/^[A-Za-z0-9_-]{10,300}$/.test(id)) {
    return Response.json({ error: "Choose a place from the suggestions" }, { status: 400, headers: NO_STORE });
  }

  if (!allowRequest(request, "place-details", 30)) {
    return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: NO_STORE });
  }

  try {
    const place = await placeDetails({ id, sessionToken: parseSessionToken(url.searchParams.get("session")) });
    return Response.json({ enabled: true, place }, { headers: NO_STORE });
  } catch (error) {
    console.error("Place details failed", error);
    return Response.json({ error: "This place could not be looked up right now" }, { status: 502, headers: NO_STORE });
  }
}
