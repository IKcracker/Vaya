import { POPULAR_ROUTES } from "@/constants/places";
import type { PublicTrip } from "./api";

/** A route between two places, with what is on offer for it right now. */
export type RouteSummary = {
  from: string;
  to: string;
  /** Upcoming rides listed on this route; 0 for a suggested route with none yet. */
  rides: number;
  /** Lowest listed seat price, as displayed, if any ride is listed. */
  fare?: string;
  fareValue?: number;
};

export function routeKey(from: string, to: string) {
  return from.trim().toLowerCase() + "|" + to.trim().toLowerCase();
}

/** Seat price in rand, from the cents field when present, otherwise from the display string. */
export function fareValue(trip: Pick<PublicTrip, "fareCents" | "fare">) {
  if (trip.fareCents > 0) return trip.fareCents / 100;
  const parsed = Number(trip.fare.replace(/[^\d.]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Groups rides by route, busiest routes first. */
export function summarizeRoutes(trips: PublicTrip[]): RouteSummary[] {
  const routes = new Map<string, RouteSummary>();
  for (const trip of trips) {
    const key = routeKey(trip.from, trip.to);
    const value = fareValue(trip);
    const current = routes.get(key);
    if (!current) {
      routes.set(key, { from: trip.from, to: trip.to, rides: 1, fare: value ? trip.fare : undefined, fareValue: value || undefined });
      continue;
    }
    current.rides += 1;
    if (value && (!current.fareValue || value < current.fareValue)) {
      current.fare = trip.fare;
      current.fareValue = value;
    }
  }
  return [...routes.values()].sort((a, b) => b.rides - a.rides);
}

/**
 * Routes worth exploring that are not already on screen: the busiest listed
 * routes first, topped up with well-travelled routes that have no rides yet.
 */
export function routeIdeas(summaries: RouteSummary[], shown: { from: string; to: string }[], limit: number) {
  const skip = new Set(shown.map((route) => routeKey(route.from, route.to)));
  const ideas = summaries.filter((route) => !skip.has(routeKey(route.from, route.to)));
  for (const route of POPULAR_ROUTES) {
    if (ideas.length >= limit) break;
    const key = routeKey(route.from, route.to);
    if (!skip.has(key) && !ideas.some((idea) => routeKey(idea.from, idea.to) === key)) ideas.push({ ...route, rides: 0 });
  }
  return ideas.slice(0, limit);
}

export function formatRand(value: number) {
  return "R" + Math.round(value).toLocaleString("en-US");
}

export function formatDuration(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (!hours) return rest + " min";
  return rest ? hours + "h " + String(rest).padStart(2, "0") + "m" : hours + "h";
}
