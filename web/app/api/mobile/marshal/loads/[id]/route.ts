import { applyMarshalAction, getMarshalLoad, type MarshalAction } from "@/lib/db/ranks";
import { requireMobileUser } from "@/lib/mobile-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const FAILURES: Record<string, { status: number; error: string }> = {
  NOT_MARSHAL: { status: 403, error: "Your account is not set up as a rank marshal" },
  LOAD_NOT_FOUND: { status: 404, error: "This taxi is not on one of your routes" },
  LOAD_CLOSED: { status: 409, error: "This taxi has already left or was removed" },
  LOAD_FULL: { status: 409, error: "This taxi is full" },
  LOAD_HAS_PASSENGERS: { status: 409, error: "This taxi has passengers. Release their seats before removing it." },
  BOOKING_NOT_FOUND: { status: 404, error: "That booking is not on this taxi" },
  BOOKING_CANNOT_RELEASE: { status: 409, error: "This seat is paid for or checked in, so it cannot be released here" },
  INVALID_ACTION: { status: 400, error: "That change is not possible" },
};

/** One taxi and its passenger list: GET /api/mobile/marshal/loads/TX-1A2B3C4D */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileUser(request);
  if ("response" in auth) return auth.response;
  const { id } = await params;

  try {
    const load = await getMarshalLoad(auth.email, id);
    if (!load) return Response.json({ error: FAILURES.LOAD_NOT_FOUND.error }, { status: 404, headers: NO_STORE });
    return Response.json(load, { headers: NO_STORE });
  } catch (error) {
    console.error("Marshal load failed", error);
    return Response.json({ error: "Unable to load this taxi" }, { status: 500, headers: NO_STORE });
  }
}

/** Reads the action a marshal sent, or null when it is not one this server knows. */
function parseAction(body: unknown): MarshalAction | null {
  if (!body || typeof body !== "object") return null;
  const input = body as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

  switch (input.type) {
    case "boarding":
    case "depart":
    case "arrive":
    case "cancel":
      return { type: input.type };
    case "assign": {
      const registration = text(input.registration);
      return registration.length >= 4 && registration.length <= 30
        ? { type: "assign", registration, driverName: text(input.driverName) }
        : null;
    }
    case "estimate": {
      const minutes = Number(input.minutes);
      return Number.isFinite(minutes) && minutes >= 0 && minutes <= 360 ? { type: "estimate", minutes } : null;
    }
    case "walk-up": {
      const seats = Number(input.seats);
      return Number.isInteger(seats) && seats !== 0 && Math.abs(seats) <= 22 ? { type: "walk-up", seats } : null;
    }
    case "check-in":
    case "undo-check-in":
    case "release": {
      const bookingId = text(input.bookingId);
      return bookingId ? { type: input.type, bookingId } : null;
    }
    default:
      return null;
  }
}

/** One action on a taxi (assign, walk-up, check-in, release, depart…): POST { type, … }. Returns the updated taxi. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireMobileUser(request);
  if ("response" in auth) return auth.response;
  const { id } = await params;

  const action = parseAction(await request.json().catch(() => null));
  if (!action) return Response.json({ error: FAILURES.INVALID_ACTION.error }, { status: 400, headers: NO_STORE });

  try {
    await applyMarshalAction(auth.email, id, action);
    const load = await getMarshalLoad(auth.email, id);
    return Response.json(load ?? { load: null }, { headers: NO_STORE });
  } catch (error) {
    const failure = FAILURES[error instanceof Error ? error.message : ""];
    if (failure) return Response.json({ error: failure.error }, { status: failure.status, headers: NO_STORE });
    console.error("Marshal action failed", error);
    return Response.json({ error: "Unable to update this taxi" }, { status: 500, headers: NO_STORE });
  }
}
