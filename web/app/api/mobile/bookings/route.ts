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
  // Every seat is paid online: a seat is only held for a passenger who pays for it. Older copies
  // of the app could still ask to reserve a taxi seat for cash, so that is refused here.
  if (body?.paymentMethod === "cash") {
    return Response.json(
      { error: "Seats can no longer be reserved to pay in cash. Pay online to book your seat.", code: "CASH_NOT_OFFERED" },
      { status: 409 },
    );
  }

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
      ? await createRankBooking({
          ...details,
          paymentMethod: "Online",
          // The town on the way where the passenger gets off, when it is not the end of the route.
          dropOff: typeof body?.dropOff === "string" ? body.dropOff.trim().slice(0, 120) : undefined,
        })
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
