import type { PassengerTrip } from "./auth";

export function parseSeatCount(value: unknown): number | null {
  if (value === undefined) return 1;
  if (typeof value !== "string" || !/^\d+$/.test(value)) return null;
  const seats = Number(value);
  return Number.isInteger(seats) && seats >= 1 && seats <= 8 ? seats : null;
}

export function isUpcomingBooking(trip: PassengerTrip, now: number) {
  if (["Cancelled", "Completed"].includes(trip.bookingStatus) ||
      ["Cancelled", "Completed"].includes(trip.tripStatus)) return false;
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
  "bookingStatus" | "paymentStatus" | "tripStatus" | "amount">): {
  label: string;
  tone: BookingTone;
  action: string;
  target: "payment" | "progress" | "completed";
} {
  const paid = trip.paymentStatus === "Paid";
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
  trip: { departureAt: string; status: string };
}, now: number) {
  return booking.status === "Awaiting payment" && booking.paymentStatus === "Pending" &&
    ["Scheduled", "On schedule", "Full"].includes(booking.trip.status) &&
    booking.payments.length === 0 && new Date(booking.trip.departureAt).getTime() > now;
}
