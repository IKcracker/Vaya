import type { PassengerTrip } from "./auth";

export function parseSeatCount(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const seats = Number(value);
  return Number.isInteger(seats) && seats >= 1 && seats <= 8 ? seats : null;
}

export function isUpcomingBooking(trip: PassengerTrip, now: number) {
  if (["Cancelled", "Completed", "Missed"].includes(trip.bookingStatus) ||
      ["Cancelled", "Completed"].includes(trip.tripStatus)) return false;
  // A rank taxi leaves when full, so its time is an estimate: the seat stays current until the trip ends.
  if (trip.rank) return true;
  // Active journeys remain reachable after their scheduled departure time.
  return ["Boarding", "On schedule"].includes(trip.tripStatus) ||
    new Date(trip.departureAt).getTime() >= now;
}

export type BookingTone = "warning" | "success" | "info" | "neutral";

/**
 * What a passenger should see for a booking, and what they can do next.
 * Payment comes first: an unpaid reservation is not a confirmed trip.
 */
export function describeBooking(trip: Pick<PassengerTrip,
  "bookingStatus" | "paymentStatus" | "tripStatus" | "amount" | "rank" | "paymentMethod" | "checkedInAt" | "closedReason">): {
  label: string;
  tone: BookingTone;
  action: string;
  /** "ticket" is the boarding ticket for a seat on a rank taxi. */
  target: "payment" | "progress" | "completed" | "ticket";
} {
  const paid = trip.paymentStatus === "Paid";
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
