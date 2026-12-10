/**
 * Google Places (New) and Geocoding calls for the passenger app: place suggestions while typing,
 * the town behind a chosen suggestion, and the address of the phone's position.
 *
 * Uses GOOGLE_MAPS_SERVER_KEY, a server-only key restricted to "Places API (New)" and
 * "Geocoding API". It is not the key built into the app (that one only draws maps), so it never
 * leaves the server. Without it every function returns null and the app keeps its own town list.
 *
 * Google's terms do not allow storing these results, so nothing here is cached.
 */

export type PlaceSuggestion = {
  id: string;
  /** The place itself, for example "Polokwane". This is what goes in the search field. */
  title: string;
  /** Where it is, for example "Limpopo" or "Johannesburg". */
  subtitle: string;
  kind: "town" | "suburb" | "place";
};

export type PlaceDetails = {
  id: string;
  location: { latitude: number; longitude: number };
  /** The town the place belongs to, when Google knows it. */
  town: string | null;
  province: string | null;
  address: string | null;
};

export type ReverseGeocode = {
  town: string | null;
  suburb: string | null;
  province: string | null;
  /** Street address of the position, for example "12 Jan Smuts Ave, Braamfontein". */
  address: string | null;
};

type Coordinate = { latitude: number; longitude: number };

type AddressComponent = { longText?: string; long_name?: string; types?: string[] };

const PLACES_URL = "https://places.googleapis.com/v1";
const GEOCODE_URL = "https://maps.googleapis.com/maps/api/geocode/json";
const TIMEOUT_MS = 6_000;
/** Towns and suburbs: the trip search works town to town, so street addresses and shops would not find rides. */
const PLACE_TYPES = ["locality", "sublocality", "administrative_area_level_3", "postal_town"];
const COUNTRY_SUFFIX = /,?\s*South Africa$/i;

export function googlePlacesEnabled() {
  return Boolean(serverKey());
}

function serverKey() {
  return process.env.GOOGLE_MAPS_SERVER_KEY?.trim() || null;
}

/** Roughly South Africa, Lesotho and Eswatini with a margin, so the endpoints are not a free geocoder for the world. */
function isInSouthernAfrica({ latitude, longitude }: Coordinate) {
  return latitude >= -36 && latitude <= -21 && longitude >= 15 && longitude <= 34;
}

/** A position from query parameters, or null when missing, malformed or outside southern Africa. */
export function parseCoordinate(lat: string | null, lng: string | null): Coordinate | null {
  if (!lat || !lng) return null;
  const point = { latitude: Number(lat), longitude: Number(lng) };
  return Number.isFinite(point.latitude) && Number.isFinite(point.longitude) && isInSouthernAfrica(point) ? point : null;
}

/** Google expects a URL-safe token of at most 36 characters, the same for every call in one typing session. */
export function parseSessionToken(value: string | null) {
  return value && /^[A-Za-z0-9_-]{8,36}$/.test(value) ? value : undefined;
}

async function googleFetch(url: string, init: RequestInit) {
  const response = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.error?.message ?? `Google request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

export async function suggestPlaces(input: {
  query: string;
  sessionToken?: string;
  near?: Coordinate | null;
}): Promise<PlaceSuggestion[] | null> {
  const key = serverKey();
  if (!key) return null;

  const payload = await googleFetch(`${PLACES_URL}/places:autocomplete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Goog-Api-Key": key,
      "X-Goog-FieldMask":
        "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat,suggestions.placePrediction.types",
    },
    body: JSON.stringify({
      input: input.query,
      includedRegionCodes: ["za", "ls", "sz"],
      includedPrimaryTypes: PLACE_TYPES,
      languageCode: "en",
      regionCode: "za",
      ...(input.sessionToken ? { sessionToken: input.sessionToken } : {}),
      ...(input.near
        ? { locationBias: { circle: { center: input.near, radius: 50_000 } } }
        : {}),
    }),
  });

  const suggestions: PlaceSuggestion[] = [];
  for (const item of payload?.suggestions ?? []) {
    const prediction = item?.placePrediction;
    const title = prediction?.structuredFormat?.mainText?.text?.trim();
    if (!prediction?.placeId || !title) continue;
    const types: string[] = prediction.types ?? [];
    suggestions.push({
      id: prediction.placeId,
      title,
      subtitle: (prediction.structuredFormat?.secondaryText?.text ?? "").replace(COUNTRY_SUFFIX, "").trim(),
      kind: types.some((type) => type.startsWith("sublocality"))
        ? "suburb"
        : types.includes("locality") || types.includes("postal_town") || types.includes("administrative_area_level_3")
          ? "town"
          : "place",
    });
  }
  return suggestions;
}

/** Looks up a chosen suggestion. Passing the same session token ends the typing session, which Google bills as one lookup. */
export async function placeDetails(input: { id: string; sessionToken?: string }): Promise<PlaceDetails | null> {
  const key = serverKey();
  if (!key) return null;

  const params = new URLSearchParams({ languageCode: "en", regionCode: "za" });
  if (input.sessionToken) params.set("sessionToken", input.sessionToken);

  // Essentials fields only (no name, rating or photos), the cheapest Place Details tier.
  const payload = await googleFetch(`${PLACES_URL}/places/${encodeURIComponent(input.id)}?${params}`, {
    headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "id,location,addressComponents,formattedAddress" },
  });

  const latitude = Number(payload?.location?.latitude);
  const longitude = Number(payload?.location?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;

  const components: AddressComponent[] = payload?.addressComponents ?? [];
  return {
    id: payload?.id ?? input.id,
    location: { latitude, longitude },
    town: component(components, ["locality", "postal_town", "administrative_area_level_3"]),
    province: component(components, ["administrative_area_level_1"]),
    address: typeof payload?.formattedAddress === "string" ? tidyAddress(payload.formattedAddress) : null,
  };
}

/** The address, suburb and town at a position. */
export async function reverseGeocode(position: Coordinate): Promise<ReverseGeocode | null> {
  const key = serverKey();
  if (!key) return null;

  const params = new URLSearchParams({
    latlng: `${position.latitude},${position.longitude}`,
    language: "en",
    region: "za",
    key,
  });
  const payload = await googleFetch(`${GEOCODE_URL}?${params}`, {});

  if (payload?.status === "ZERO_RESULTS") return { town: null, suburb: null, province: null, address: null };
  if (payload?.status !== "OK") throw new Error(payload?.error_message ?? `Geocoding failed (${payload?.status})`);

  const results: { formatted_address?: string; address_components?: AddressComponent[]; types?: string[] }[] =
    payload.results ?? [];
  // Results run from the most precise (a street address) to the broadest (the country).
  const components = results.flatMap((result) => result.address_components ?? []);
  const precise = results.find((result) =>
    result.types?.some((type) => ["street_address", "premise", "subpremise", "route", "establishment", "point_of_interest"].includes(type)),
  );

  return {
    town: component(components, ["locality", "postal_town", "administrative_area_level_3"]),
    suburb: component(components, ["sublocality_level_1", "sublocality", "neighborhood"]),
    province: component(components, ["administrative_area_level_1"]),
    address: precise?.formatted_address ? tidyAddress(precise.formatted_address) : null,
  };
}

/** "12 Jan Smuts Ave, Braamfontein, Johannesburg, 2001, South Africa" without the postcode and country. */
function tidyAddress(value: string) {
  return value.replace(COUNTRY_SUFFIX, "").replace(/,?\s*\d{4}$/, "").trim() || null;
}

/** The first component of the first matching type, trying types in order of preference. */
function component(components: AddressComponent[], types: string[]) {
  for (const type of types) {
    const match = components.find((item) => item.types?.includes(type));
    const text = (match?.longText ?? match?.long_name)?.trim();
    if (text) return text;
  }
  return null;
}
