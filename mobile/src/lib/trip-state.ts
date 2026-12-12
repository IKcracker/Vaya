import type { PassengerTrip } from "./auth";

export function parseSeatCount(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const seats = Number(value);
  return Number.isInteger(seats) && seats >= 1 && seats <= 8 ? seats : null;
}

/** How long after its leaving time a trip that nobody closed still counts as coming up. */
const STALE_AFTER_MS = 12 * 60 * 60 * 1000;

function isClosedBooking(trip: Pick<PassengerTrip, "bookingStatus" | "tripStatus">) {
  return ["Cancelled", "Completed", "Missed"].includes(trip.bookingStatus) ||
    ["Cancelled", "Completed"].includes(trip.tripStatus);
}

/**
 * True for a booking that was never closed although its leaving time passed long ago, for example
 * a ride the driver never ended. It belongs with past trips, not with what is coming up.
 */
export function isStaleBooking(
  trip: Pick<PassengerTrip, "bookingStatus" | "tripStatus" | "departureAt" | "rank">,
  now: number,
) {
  if (isClosedBooking(trip)) return false;
  // A taxi that has left is on the road: the server closes it once the route's travel time is up.
  if (trip.rank?.departedAt) return false;
  return new Date(trip.departureAt).getTime() + STALE_AFTER_MS < now;
}

/**
 * True when an unpaid booking can no longer be paid: the trip has left, or the time to pay ran out.
 * The server refuses the payment in the same cases, so the app must not offer it.
 */
export function isPaymentClosed(
  trip: {
    bookingStatus: string;
    paymentStatus: string;
    tripStatus: string;
    departureAt?: string;
    holdExpiresAt?: string | null;
    rank?: { departedAt?: string | null } | null;
  },
  now: number,
) {
  if (trip.paymentStatus === "Paid") return false;
  if (isClosedBooking(trip) || trip.tripStatus === "In progress") return true;
  if (trip.holdExpiresAt && new Date(trip.holdExpiresAt).getTime() <= now) return true;
  // A rank taxi waits until it is full, so only its real leaving closes payment.
  if (trip.rank) return Boolean(trip.rank.departedAt);
  return trip.departureAt ? new Date(trip.departureAt).getTime() <= now : false;
}

export function isUpcomingBooking(trip: PassengerTrip, now: number) {
  if (isClosedBooking(trip) || isStaleBooking(trip, now)) return false;
  // An unpaid seat on a trip that has left is not a trip to come.
  if (isPaymentClosed(trip, now)) return false;
  // A rank taxi leaves when full, so its time is an estimate: the seat stays current until the trip ends.
  if (trip.rank) return true;
  // Active journeys remain reachable for a while after their scheduled departure time.
  return ["Boarding", "On schedule"].includes(trip.tripStatus) ||
    new Date(trip.departureAt).getTime() >= now;
}

export type BookingTone = "warning" | "success" | "info" | "neutral";

/**
 * What a passenger should see for a booking, and what they can do next.
 * Payment comes first: an unpaid reservation is not a confirmed trip.
 */
export function describeBooking(trip: Pick<PassengerTrip,
  "bookingStatus" | "paymentStatus" | "tripStatus" | "amount" | "rank" | "paymentMethod" | "checkedInAt" | "closedReason"> &
  Partial<Pick<PassengerTrip, "departureAt" | "holdExpiresAt">>,
  /** The current time: payment is only offered while the trip can still be paid for. */
  now: number = Date.now()): {
  label: string;
  tone: BookingTone;
  action: string;
  /** "ticket" is the boarding ticket for a seat on a rank taxi. */
  target: "payment" | "progress" | "completed" | "ticket";
} {
  const paid = trip.paymentStatus === "Paid";
  const open = !isClosedBooking(trip);
  if (open && !paid && !trip.checkedInAt && isPaymentClosed(trip, now)) {
    // The trip left without this seat being paid: nothing is due and nothing can be paid.
    return { label: "Not paid", tone: "neutral", action: "View details", target: trip.rank ? "ticket" : "payment" };
  }
  if (open && trip.departureAt && isStaleBooking({ ...trip, departureAt: trip.departureAt }, now)) {
    // The leaving time passed long ago and nobody closed the trip: there is no live trip to follow.
    return { label: "Date passed", tone: "neutral", action: "View details", target: trip.rank ? "ticket" : "payment" };
  }
  if (trip.rank) {
    const ticket = { action: "Show ticket", target: "ticket" as const };
    if (trip.bookingStatus === "Cancelled" || trip.tripStatus === "Cancelled") {
      // "Expired" is a seat given up because its deadline passed, not one the passenger cancelled.
      const label = trip.closedReason === "Expired" ? "Seat expired" : "Cancelled";
      return { label, tone: "neutral", ...ticket, action: "View details" };
    }
    if (trip.bookingStatus === "Missed") {
      return { label: "Missed taxi", tone: "neutral", ...ticket, action: "View details" };
    }
    if (trip.bookingStatus === "Completed" || trip.tripStatus === "Completed") {
      return { label: "Completed", tone: "neutral", ...ticket, action: "View details" };
    }
    if (trip.tripStatus === "In progress") return { label: "On the road", tone: "info", ...ticket };
    if (trip.checkedInAt) return { label: "On board", tone: "success", ...ticket };
    if (!paid) {
      return trip.paymentMethod === "Cash"
        ? { label: "Pay at rank", tone: "info", ...ticket }
        : { label: "Payment due", tone: "warning", action: `Pay ${trip.amount}`, target: "payment" };
    }
    return trip.tripStatus === "Boarding"
      ? { label: "Loading now", tone: "info", ...ticket }
      : { label: "Seat confirmed", tone: "success", ...ticket };
  }
  if (trip.bookingStatus === "Cancelled" || trip.tripStatus === "Cancelled") {
    return { label: "Cancelled", tone: "neutral", action: "View details", target: "payment" };
  }
  if (!paid) {
    return trip.bookingStatus === "Completed" || trip.tripStatus === "Completed"
      ? { label: "Closed unpaid", tone: "neutral", action: "View details", target: "payment" }
      : { label: "Payment due", tone: "warning", action: `Pay ${trip.amount}`, target: "payment" };
  }
  if (trip.tripStatus === "Completed" || trip.bookingStatus === "Completed") {
    return { label: "Completed", tone: "neutral", action: "View trip", target: "completed" };
  }
  if (trip.tripStatus === "Boarding") {
    return { label: "Boarding now", tone: "info", action: "Follow your trip", target: "progress" };
  }
  // "On schedule" is the driver confirming a not-yet-departed trip.
  return {
    label: trip.tripStatus === "On schedule" ? "On schedule" : "Confirmed",
    tone: "success",
    action: "Follow your trip",
    target: "progress",
  };
}

export function canReleaseReservation(booking: {
  status: string;
  paymentStatus: string;
  payments: unknown[];
  checkedInAt?: string | null;
  rank?: { departedAt: string | null } | null;
  trip: { departureAt: string; status: string };
}, now: number) {
  if (booking.rank) {
    // A rank seat can be given up until the passenger boards or the taxi leaves, whatever the estimate says.
    const unpaid =
      (booking.status === "Reserved" && booking.paymentStatus === "Pay at rank") ||
      (booking.status === "Awaiting payment" && booking.paymentStatus === "Pending" && booking.payments.length === 0);
    return unpaid && !booking.checkedInAt && !booking.rank.departedAt &&
      ["Scheduled", "On schedule", "Boarding", "Full"].includes(booking.trip.status);
  }
  return booking.status === "Awaiting payment" && booking.paymentStatus === "Pending" &&
    ["Scheduled", "On schedule", "Full"].includes(booking.trip.status) &&
    booking.payments.length === 0 && new Date(booking.trip.departureAt).getTime() > now;
}
