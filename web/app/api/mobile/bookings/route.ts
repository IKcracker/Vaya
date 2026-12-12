import { isDatabaseConfigured } from "@/lib/db";
import {
  createPublicBooking,
  getPassengerAccountByEmail,
} from "@/lib/db/public";
import { createRankBooking, isRankTripId } from "@/lib/db/ranks";
import {
  getMobileSessionCookie,
  getPassengerSession,
} from "@/lib/passenger-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Reasons a taxi seat cannot be booked, in words for the passenger. The app also gets the code. */
const RANK_FAILURES: Record<string, { status: number; error: string }> = {
  RANK_SALES_PAUSED: { status: 409, error: "Taxi seat bookings are paused right now. Please try again later." },
  SOLD_OUT: { status: 409, error: "The rank has no more taxis to book for this day. Choose a time that still has seats, or another day." },
  DATE_CLOSED: { status: 409, error: "This route is not taking bookings on that date. Choose another day." },
  CASH_SEAT_LIMIT: { status: 409, error: "You can reserve up to 4 seats to pay in cash. Pay online to book a bigger group." },
  CASH_LIMIT: { status: 409, error: "You already have 2 unpaid cash seats reserved. Travel on one or give it up before reserving another, or pay online." },
};

export async function POST(request: Request) {
  const auth = await getPassengerSession(getMobileSessionCookie(request));

  if (auth.status === "unconfigured") {
    return Response.json(
      { error: "Passenger authentication is not configured" },
      { status: 503 },
    );
  }

  if (auth.status !== "authenticated" || !auth.user.email) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isDatabaseConfigured()) {
    return Response.json(
      { error: "Database is not configured" },
      { status: 503 },
    );
  }

  const body = await request.json().catch(() => null);
  const tripId = typeof body?.tripId === "string" ? body.tripId.trim() : "";
  const seats = Number(body?.seats ?? 1);
  const expectedFareCents = body?.expectedFareCents;
  // Taxi seats can be paid online or in cash at the rank; private rides are always paid online.
  const paymentMethod = body?.paymentMethod === "cash" ? "Cash" : "Online";

  if (!tripId || !Number.isInteger(seats) || seats < 1 || seats > 8 ||
      (expectedFareCents !== undefined && (!Number.isInteger(expectedFareCents) || expectedFareCents < 1))) {
    return Response.json(
      { error: "Valid trip and seat count are required" },
      { status: 400 },
    );
  }

  const passenger = await getPassengerAccountByEmail(auth.user.email);

  if (!passenger) {
    return Response.json(
      { error: "Complete your passenger profile before booking" },
      { status: 409 },
    );
  }

  try {
    const details = {
      tripId,
      seats,
      expectedFareCents,
      passenger: {
        name: passenger.name,
        email: passenger.email,
        city: passenger.city,
      },
    };
    const booking = (await isRankTripId(tripId))
      ? await createRankBooking({ ...details, paymentMethod })
      : await createPublicBooking(details);

    return Response.json({ booking }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "OWN_TRIP_BOOKING") {
      return Response.json(
        {
          error:
            "You cannot book your own ride. Open driver mode to manage it.",
        },
        { status: 403 },
      );
    }
    if (error instanceof Error && error.message === "TRIP_UNAVAILABLE") {
      return Response.json(
        { error: "This ride's seats, fare or departure have changed. Review the ride and try again." },
        { status: 409 },
      );
    }

    const rankFailure = RANK_FAILURES[error instanceof Error ? error.message : ""];
    if (rankFailure) {
      return Response.json(
        { error: rankFailure.error, code: error instanceof Error ? error.message : undefined },
        { status: rankFailure.status },
      );
    }

    if (error instanceof Error && error.message === "PASSENGER_BLOCKED") {
      return Response.json(
        { error: "This passenger account cannot create bookings" },
        { status: 403 },
      );
    }

    console.error("Authenticated booking creation failed", error);
    return Response.json(
      { error: "Unable to create booking" },
      { status: 500 },
    );
  }
}
