import type { DriverEarnings, MobileDriverTrip } from "@/lib/auth";

/**
 * Driver reports, worked out on the phone from data the app already loads: the driver's
 * trips (every trip they have published) and their earnings (paid bookings, by month).
 */

export type ReportPeriod = "month" | "half" | "all";

export const REPORT_PERIODS: { key: ReportPeriod; label: string; short: string }[] = [
  { key: "month", label: "This month", short: "this month" },
  { key: "half", label: "6 months", short: "in the last 6 months" },
  { key: "all", label: "All time", short: "all time" },
];

export type RouteReport = {
  key: string;
  from: string;
  to: string;
  rides: number;
  passengers: number;
  bookedCents: number;
};

export type DriverReport = {
  period: ReportPeriod;
  /** Paid bookings settled in the period; null while earnings are loading or unavailable. */
  earnedCents: number | null;
  /** Rides that reached "Completed", by departure date. */
  completed: number;
  cancelled: number;
  /** Seats booked on completed rides. */
  passengers: number;
  /** Seats offered on completed rides. */
  seatsOffered: number;
  /** Share of offered seats that were booked on completed rides (0–1); null with no completed rides. */
  fillRate: number | null;
  /** Average fare per booked seat on completed rides, in cents; null with no passengers. */
  averageFareCents: number | null;
  /** Busiest routes among completed rides, most rides first. */
  topRoutes: RouteReport[];
};

/** Start of the period (local time), or null for all time. */
export function periodStart(period: ReportPeriod, now: number) {
  const date = new Date(now);
  if (period === "month") return new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  if (period === "half") return new Date(date.getFullYear(), date.getMonth() - 5, 1).getTime();
  return null;
}

/** Earnings for the period. The server's chart is the last six months, oldest first. */
export function periodEarnings(earnings: DriverEarnings | null | undefined, period: ReportPeriod) {
  if (!earnings) return null;
  if (period === "month") return earnings.thisMonthCents;
  if (period === "half") return earnings.chart.reduce((sum, item) => sum + item.amountCents, 0);
  return earnings.totalCents;
}

/** This month against last month, as a whole percentage; null when last month had nothing to compare. */
export function monthChange(earnings: DriverEarnings | null | undefined) {
  const chart = earnings?.chart ?? [];
  if (chart.length < 2) return null;
  const previous = chart[chart.length - 2];
  const current = chart[chart.length - 1];
  if (previous.amountCents <= 0) return null;
  return { percent: Math.round(((current.amountCents - previous.amountCents) / previous.amountCents) * 100), against: previous.label };
}

export function buildDriverReport(
  trips: MobileDriverTrip[],
  earnings: DriverEarnings | null | undefined,
  period: ReportPeriod,
  now: number,
): DriverReport {
  const start = periodStart(period, now);
  const inPeriod = start === null ? trips : trips.filter((trip) => new Date(trip.departureAt).getTime() >= start);
  const completed = inPeriod.filter((trip) => trip.status === "Completed");
  const cancelled = inPeriod.filter((trip) => trip.status === "Cancelled").length;
  const passengers = completed.reduce((sum, trip) => sum + trip.seatsBooked, 0);
  const seatsOffered = completed.reduce((sum, trip) => sum + trip.seatCapacity, 0);
  const bookedCents = completed.reduce((sum, trip) => sum + trip.seatsBooked * trip.fareCents, 0);

  const routes = new Map<string, RouteReport>();
  for (const trip of completed) {
    const key = `${trip.from.trim().toLowerCase()}|${trip.to.trim().toLowerCase()}`;
    const route = routes.get(key) ?? { key, from: trip.from, to: trip.to, rides: 0, passengers: 0, bookedCents: 0 };
    route.rides += 1;
    route.passengers += trip.seatsBooked;
    route.bookedCents += trip.seatsBooked * trip.fareCents;
    routes.set(key, route);
  }

  return {
    period,
    earnedCents: periodEarnings(earnings, period),
    completed: completed.length,
    cancelled,
    passengers,
    seatsOffered,
    fillRate: seatsOffered > 0 ? Math.min(1, passengers / seatsOffered) : null,
    averageFareCents: passengers > 0 ? Math.round(bookedCents / passengers) : null,
    topRoutes: [...routes.values()].sort((a, b) => b.rides - a.rides || b.passengers - a.passengers).slice(0, 3),
  };
}
