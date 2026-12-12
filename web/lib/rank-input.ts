import type { RouteInput, RouteStop } from "@/lib/db/ranks";

/** Reads and checks what an admin typed for ranks. Each parser returns the clean value or an error message. */

type Parsed<T> = { value: T } | { error: string };

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/** Rand typed by an admin ("450" or "450.50") as cents, or null when it is not an amount in range. */
function cents(value: unknown, min: number, max: number) {
  const rand = Number(value);
  return Number.isFinite(rand) && rand >= min && rand <= max ? Math.round(rand * 100) : null;
}

function whole(value: unknown, min: number, max: number) {
  // An empty field is "not entered", not zero.
  if (value === null || value === undefined || (typeof value === "string" && !value.trim())) return null;
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

/**
 * Towns a route passes, typed one per line as "Town" or "Town, fare" (the fare to get off there;
 * without one the stop costs the full fare). Also accepts a list of `{ name, fare }`.
 */
function parseStops(value: unknown): Parsed<RouteStop[]> {
  const lines: unknown[] = typeof value === "string" ? value.split(/\r?\n/) : Array.isArray(value) ? value : [];
  const stops: RouteStop[] = [];
  for (const line of lines) {
    let name = "";
    let fare: unknown;
    if (typeof line === "string") {
      const comma = line.lastIndexOf(",");
      name = text(comma < 0 ? line : line.slice(0, comma), 120);
      fare = comma < 0 ? "" : line.slice(comma + 1).replace(/^\s*R/i, "").trim();
    } else if (line && typeof line === "object") {
      const item = line as Record<string, unknown>;
      name = text(item.name, 120);
      fare = item.fare;
    }
    if (!name) continue;
    if (name.length < 2) return { error: `"${name}" is too short for a town on the way` };
    if (stops.some((stop) => stop.name.toLowerCase() === name.toLowerCase())) {
      return { error: `${name} is listed twice in the towns on the way` };
    }
    const hasFare = fare !== undefined && fare !== null && String(fare).trim() !== "";
    const fareCents = hasFare ? cents(fare, 10, 5000) : null;
    if (hasFare && fareCents === null) return { error: `Enter the fare to ${name} in rand, between R10 and R5,000` };
    stops.push({ name, fareCents });
  }
  if (stops.length > 20) return { error: "A route can have up to 20 towns on the way" };
  return { value: stops };
}

export function parseAssociation(body: Record<string, unknown>): Parsed<{
  name: string;
  region: string;
  contactName: string;
  contactPhone: string;
}> {
  const name = text(body.name, 160);
  if (name.length < 3) return { error: "Enter the association's name" };
  return {
    value: {
      name,
      region: text(body.region, 120),
      contactName: text(body.contactName, 160),
      contactPhone: text(body.contactPhone, 40),
    },
  };
}

export function parseRank(body: Record<string, unknown>): Parsed<{
  associationId: string;
  name: string;
  city: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}> {
  if (!isUuid(body.associationId)) return { error: "Choose an association" };
  const name = text(body.name, 160);
  const city = text(body.city, 120);
  if (name.length < 3) return { error: "Enter the rank's name" };
  if (city.length < 2) return { error: "Enter the town the rank is in" };

  const hasPosition = body.latitude !== undefined && body.latitude !== null && body.latitude !== "";
  const latitude = hasPosition ? Number(body.latitude) : null;
  const longitude = hasPosition ? Number(body.longitude) : null;
  if (hasPosition && (!Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude as number) > 90 || Math.abs(longitude as number) > 180)) {
    return { error: "The rank's map position is not valid" };
  }
  return { value: { associationId: body.associationId, name, city, address: text(body.address, 240), latitude, longitude } };
}

/** Fare, fee, seats and hours of a route; `partial` checks only the fields that were sent (for edits). */
export function parseRouteTerms(body: Record<string, unknown>, partial: boolean): Parsed<Partial<Omit<RouteInput, "rankId" | "toCity">>> {
  const terms: Partial<Omit<RouteInput, "rankId" | "toCity">> = {};
  const sent = (key: string) => !partial || body[key] !== undefined;

  if (sent("fare")) {
    const fareCents = cents(body.fare, 10, 5000);
    if (fareCents === null) return { error: "Enter the fare in rand, between R10 and R5,000" };
    terms.fareCents = fareCents;
  }
  if (sent("bookingFee")) {
    const feeCents = cents(body.bookingFee ?? 10, 0, 200);
    if (feeCents === null) return { error: "Enter the booking fee in rand, between R0 and R200" };
    terms.bookingFeeCents = feeCents;
  }
  if (sent("seatCapacity")) {
    const seats = whole(body.seatCapacity ?? 15, 4, 35);
    if (seats === null) return { error: "Seats per taxi must be between 4 and 35" };
    terms.seatCapacity = seats;
  }
  if (sent("firstDeparture") || sent("lastDeparture")) {
    const first = text(body.firstDeparture ?? "05:00", 5);
    const last = text(body.lastDeparture ?? "17:00", 5);
    if (!TIME.test(first) || !TIME.test(last)) return { error: "Enter rank hours as HH:MM, for example 05:00" };
    if (last < first) return { error: "The last departure must be after the first" };
    terms.firstDeparture = first;
    terms.lastDeparture = last;
  }
  if (sent("fillMinutes")) {
    const fill = whole(body.fillMinutes ?? 60, 15, 240);
    if (fill === null) return { error: "Time between taxis must be 15 to 240 minutes" };
    terms.fillMinutes = fill;
  }
  if (sent("durationMinutes")) {
    const duration = whole(body.durationMinutes ?? 240, 30, 1440);
    if (duration === null) return { error: "Trip time must be 30 minutes to 24 hours" };
    terms.durationMinutes = duration;
  }
  if (sent("dailyTaxis")) {
    const taxis = whole(body.dailyTaxis, 0, 200);
    if (taxis === null) return { error: "Enter how many taxis the rank has for this route on a normal day (0 to 200)" };
    terms.dailyTaxis = taxis;
  }
  if (sent("dropOff")) terms.dropOff = text(body.dropOff, 240);
  if (sent("stops")) {
    const stops = parseStops(body.stops);
    if ("error" in stops) return stops;
    terms.stops = stops.value;
  }
  return { value: terms };
}

/** One date on a route that differs from the normal day. */
export function parseServiceDay(body: Record<string, unknown>): Parsed<{
  routeId: string;
  date: string;
  taxis: number | null;
  closed: boolean;
  note: string;
}> {
  if (!isUuid(body.routeId)) return { error: "Choose a route" };
  const date = text(body.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00Z`).getTime())) {
    return { error: "Choose a date" };
  }
  // South African time: a date is past once the day is over there.
  const today = new Date(Date.now() + 2 * 60 * 60_000).toISOString().slice(0, 10);
  if (date < today) return { error: "Choose today or a later date" };
  const closed = body.closed === true;
  const taxis = closed ? null : whole(body.taxis, 0, 200);
  if (!closed && taxis === null) return { error: "Enter how many taxis the rank has that day (0 to 200), or close the date" };
  return { value: { routeId: body.routeId, date, taxis, closed, note: text(body.note, 200) } };
}

export function parseRoute(body: Record<string, unknown>): Parsed<RouteInput> {
  if (!isUuid(body.rankId)) return { error: "Choose the rank this route leaves from" };
  const toCity = text(body.toCity, 120);
  if (toCity.length < 2) return { error: "Enter the destination town" };
  const terms = parseRouteTerms(body, false);
  if ("error" in terms) return terms;
  if (terms.value.stops?.some((stop) => stop.name.toLowerCase() === toCity.toLowerCase())) {
    return { error: `${toCity} is where the route ends, so it cannot also be a town on the way` };
  }
  return { value: { rankId: body.rankId, toCity, ...(terms.value as Omit<RouteInput, "rankId" | "toCity">) } };
}

export function parseStaff(body: Record<string, unknown>): Parsed<{
  associationId: string;
  rankId: string | null;
  name: string;
  email: string;
  phone: string;
  role: "Marshal" | "Manager";
}> {
  if (!isUuid(body.associationId)) return { error: "Choose an association" };
  const name = text(body.name, 160);
  const email = text(body.email, 255).toLowerCase();
  if (name.length < 2) return { error: "Enter the marshal's name" };
  if (!/^\S+@\S+\.\S+$/.test(email)) return { error: "Enter the email the marshal signs in to the app with" };
  const rankId = isUuid(body.rankId) ? body.rankId : null;
  return {
    value: {
      associationId: body.associationId,
      rankId,
      name,
      email,
      phone: text(body.phone, 40),
      role: body.role === "Manager" ? "Manager" : "Marshal",
    },
  };
}
