import { useEffect, useState } from "react";
import type { PassengerTrip } from "@/lib/auth";

/** Current time, refreshed on an interval, for countdowns and greetings. */
export function useNow(interval: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}

export function greet(now: number) {
  const hour = new Date(now).getHours();
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}

/** "Johannesburg → Durban" (or with ->, — or –) as its two towns. */
export function splitRoute(route: string): [string, string | null] {
  const parts = route.split(/\s*(?:→|->|—|–)\s*/).filter(Boolean);
  return parts.length === 2 ? [parts[0], parts[1]] : [route, null];
}

export function liveStatus(trip: PassengerTrip, now: number) {
  if (trip.rank) {
    // A rank taxi leaves when full: it is "live" while it loads and once the marshal sends it off.
    if (["Cancelled", "Missed", "Completed"].includes(trip.bookingStatus)) return null;
    if (trip.tripStatus === "In progress") return "On the road";
    return trip.tripStatus === "Boarding" ? "Loading now" : null;
  }
  if (trip.tripStatus === "Boarding") return "Boarding now";
  if (trip.tripStatus === "On schedule" && new Date(trip.departureAt).getTime() <= now) return "On the road";
  return null;
}

/** Time until departure: a short value for display and a spoken label. */
export function timeLeft(trip: PassengerTrip, now: number) {
  const minutes = Math.round((new Date(trip.departureAt).getTime() - now) / 60_000);
  if (minutes <= 0) return null;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const plural = (count: number, unit: string) => count + " " + unit + (count === 1 ? "" : "s");
  if (days >= 1) return { value: days + "d " + pad(hours) + "h", label: plural(days, "day") + " " + plural(hours, "hour") };
  if (hours >= 1) return { value: hours + "h " + pad(mins) + "m", label: plural(hours, "hour") + " " + plural(mins, "minute") };
  return { value: mins + " min", label: plural(mins, "minute") };
}

export function pad(value: number) {
  return String(value).padStart(2, "0");
}

export function hash(value: string) {
  let total = 0;
  for (let index = 0; index < value.length; index += 1) total = (total * 31 + value.charCodeAt(index)) >>> 0;
  return total;
}

export function initials(name: string) {
  return name.trim().split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

export function shortName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.length > 1 ? parts[0] + " " + parts[parts.length - 1][0] + "." : name;
}

export function relativeDay(value: string, now: number) {
  const day = new Date(value);
  const today = new Date(now);
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const diff = Math.round((new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime() - start) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return formatDay(value);
}

export function formatDay(value: string | number) {
  return new Intl.DateTimeFormat("en-ZA", { weekday: "short", day: "numeric", month: "short" }).format(new Date(value)).replace(/,/g, "");
}

export function formatMonth(value: string | number) {
  return new Intl.DateTimeFormat("en-ZA", { month: "short" }).format(new Date(value)).toUpperCase();
}

export function formatTime(value: string | number) {
  return new Intl.DateTimeFormat("en-ZA", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}
