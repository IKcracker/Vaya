import { googlePlacesEnabled, parseCoordinate, reverseGeocode } from "@/lib/maps/google-places";
import { allowRequest } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** Address, suburb and town at the phone's position: GET /api/public/places/reverse?lat=…&lng=… */
export async function GET(request: Request) {
  if (!googlePlacesEnabled()) {
    return Response.json({ enabled: false, location: null }, { headers: NO_STORE });
  }

  const url = new URL(request.url);
  const position = parseCoordinate(url.searchParams.get("lat"), url.searchParams.get("lng"));

  if (!position) {
    return Response.json({ error: "Location must be in South Africa" }, { status: 400, headers: NO_STORE });
  }

  if (!allowRequest(request, "reverse-geocode", 20)) {
    return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: NO_STORE });
  }

  try {
    const location = await reverseGeocode(position);
    return Response.json({ enabled: true, location }, { headers: NO_STORE });
  } catch (error) {
    console.error("Reverse geocoding failed", error);
    return Response.json({ error: "Your address could not be looked up right now" }, { status: 502, headers: NO_STORE });
  }
}
