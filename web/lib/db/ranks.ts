import "server-only";

import { and, asc, eq, gte, ilike, inArray, isNotNull, isNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import { getDb } from "./index";
import { withDbTransaction } from "./transaction";
import {
  activityLogs,
  appSettings,
  associations,
  bookings,
  passengers,
  payments,
  rankStaff,
  ranks,
  routeServiceDays,
  taxiRoutes,
  trips,
} from "./schema";

/**
 * Long-distance taxi ranks.
 *
 * An association's route has departure slots through the day ("about 07:00", "about 08:00").
 * Passengers pick a slot; their seats go to the taxi loading for that slot, and a new taxi (a
 * "load", stored as a trip with `routeId`) is opened when the current one is full. A load leaves
 * when the marshal sends it off, so `departureAt` is an estimate until `departedAt` is set.
 *
 * A slot nobody has booked yet has no row. It is offered under a virtual id,
 * `<route>.<yyyymmdd>.<hhmm>`, and becomes a real load with the first booking.
 *
 * Three rules keep the app from promising what the rank cannot deliver:
 * - Supply: bookings never open more taxis on a day than the rank has published for the route.
 * - Holds: an unpaid seat is held only until a deadline shown to the passenger, then released.
 * - Sales switch: an admin can stop new taxi bookings at once; tickets and the rank keep working.
 */

/** Loads that can still take passengers. */
const OPEN_LOAD_STATUSES = ["Scheduled", "On schedule", "Boarding"];
/** Loads that have not left yet (full ones included). */
const WAITING_LOAD_STATUSES = [...OPEN_LOAD_STATUSES, "Full"];
const SAST_OFFSET_MS = 2 * 60 * 60_000;
const BOOKING_HORIZON_DAYS = 30;
const VIRTUAL_LOAD_ID = /^(RT-[A-Z0-9]{8})\.(\d{4})(\d{2})(\d{2})\.(\d{2})(\d{2})$/;
/** Bookings that no longer hold a seat. */
const CLOSED_BOOKING_STATUSES = ["Cancelled", "Missed", "Completed"];
const RANK_SALES_KEY = "rank_sales";

/** An online booking must be paid within this long, or the seat goes back on sale. */
export const ONLINE_HOLD_MINUTES = 15;
/** A checkout that was started in time gets this much longer to report back before the seat is released. */
const ONLINE_GRACE_MINUTES = 5;
/** A cash passenger must be checked in this long before the taxi is due to leave. */
export const CASH_CHECK_IN_MINUTES = 20;
/** A cash seat is always held at least this long, so a taxi that is already loading can be reserved. */
export const CASH_MIN_HOLD_MINUTES = 15;
/** Unpaid seats block paying passengers, so cash reservations are kept small. */
export const CASH_MAX_SEATS = 4;
export const CASH_MAX_OPEN_RESERVATIONS = 2;

export type PaymentMethod = "Online" | "Cash";

/** A town a route passes where passengers can get off. Without its own fare it costs the full fare. */
export type RouteStop = { name: string; fareCents: number | null };

/** A trip nobody ended is closed this long after its leaving time. */
const ABANDONED_AFTER_HOURS = 12;

export type MarshalAction =
  | { type: "assign"; registration: string; driverName: string }
  | { type: "estimate"; minutes: number }
  | { type: "boarding" }
  | { type: "walk-up"; seats: number }
  | { type: "check-in"; bookingId: string }
  | { type: "undo-check-in"; bookingId: string }
  | { type: "release"; bookingId: string }
  | { type: "depart" }
  | { type: "arrive" }
  | { type: "cancel" };

function money(cents: number) {
  return `R${(cents / 100).toFixed(cents % 100 === 0 ? 0 : 2)}`;
}

// South Africa has one time zone and no daylight saving, so rank times are a fixed offset from UTC.
function sastDate(at: Date) {
  return new Date(at.getTime() + SAST_OFFSET_MS).toISOString().slice(0, 10);
}

function atSast(date: string, time: string) {
  return new Date(`${date}T${time}:00+02:00`);
}

function addDays(date: string, days: number) {
  const day = new Date(`${date}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function dayRange(date: string) {
  const start = atSast(date, "00:00");
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) };
}

function minutesOf(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

/** When an unpaid cash seat on a taxi due to leave at `departureAt` is given up. */
function cashHoldUntil(departureAt: Date, now: Date) {
  return new Date(
    Math.max(departureAt.getTime() - CASH_CHECK_IN_MINUTES * 60_000, now.getTime() + CASH_MIN_HOLD_MINUTES * 60_000)
  );
}

/** The moment after which a passenger who has not checked in is late for their taxi. */
function bookingDueAt(
  booking: { paymentStatus: string; paymentMethod: string; holdExpiresAt: Date | null; promisedAt: Date | null },
  load: { slotAt: Date | null; departureAt: Date }
) {
  const promised = booking.promisedAt ?? load.slotAt ?? load.departureAt;
  if (booking.paymentStatus === "Paid") return promised;
  const hold = booking.holdExpiresAt ?? promised;
  return booking.paymentMethod === "Cash" ? hold : new Date(Math.min(hold.getTime(), promised.getTime()));
}

/** What a full taxi goes back to when a seat frees up: loading if it is at the rank, otherwise still to come. */
function reopenedStatus(load: { vehicleRegistration: string | null; slotAt: Date | null; departureAt: Date }, now: Date) {
  return load.vehicleRegistration || (load.slotAt ?? load.departureAt).getTime() <= now.getTime() ? "Boarding" : "Scheduled";
}

function isIsoDate(value: string | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()));
}

const routeSelection = {
  id: taxiRoutes.id,
  publicId: taxiRoutes.publicId,
  associationId: taxiRoutes.associationId,
  rankId: taxiRoutes.rankId,
  fromCity: taxiRoutes.fromCity,
  toCity: taxiRoutes.toCity,
  dropOff: taxiRoutes.dropOff,
  fareCents: taxiRoutes.fareCents,
  bookingFeeCents: taxiRoutes.bookingFeeCents,
  seatCapacity: taxiRoutes.seatCapacity,
  firstDeparture: taxiRoutes.firstDeparture,
  lastDeparture: taxiRoutes.lastDeparture,
  fillMinutes: taxiRoutes.fillMinutes,
  durationMinutes: taxiRoutes.durationMinutes,
  dailyTaxis: taxiRoutes.dailyTaxis,
  stops: taxiRoutes.stops,
  status: taxiRoutes.status,
  associationName: associations.name,
  associationStatus: associations.status,
  rankStatus: ranks.status,
  rankName: ranks.name,
  rankCity: ranks.city,
  rankAddress: ranks.address,
  rankLatitude: ranks.latitude,
  rankLongitude: ranks.longitude,
};

type RouteRow = {
  id: string;
  publicId: string;
  associationId: string;
  rankId: string;
  fromCity: string;
  toCity: string;
  dropOff: string;
  fareCents: number;
  bookingFeeCents: number;
  seatCapacity: number;
  firstDeparture: string;
  lastDeparture: string;
  fillMinutes: number;
  durationMinutes: number;
  dailyTaxis: number;
  stops: RouteStop[];
  status: string;
  associationName: string;
  associationStatus: string;
  rankStatus: string;
  rankName: string;
  rankCity: string;
  rankAddress: string;
  rankLatitude: number | null;
  rankLongitude: number | null;
};

type LoadRow = typeof trips.$inferSelect;

/** Every departure slot of a route on a day, first to last. */
function slotsFor(route: Pick<RouteRow, "firstDeparture" | "lastDeparture" | "fillMinutes">, date: string) {
  const first = minutesOf(route.firstDeparture);
  const last = Math.max(first, minutesOf(route.lastDeparture));
  const step = Math.max(15, route.fillMinutes);
  const midnight = atSast(date, "00:00").getTime();
  const slots: Date[] = [];
  for (let minute = first; minute <= last && slots.length < 96; minute += step) {
    slots.push(new Date(midnight + minute * 60_000));
  }
  return slots;
}

function virtualLoadId(route: Pick<RouteRow, "publicId">, slotAt: Date) {
  const local = new Date(slotAt.getTime() + SAST_OFFSET_MS).toISOString();
  return `${route.publicId}.${local.slice(0, 10).replaceAll("-", "")}.${local.slice(11, 16).replace(":", "")}`;
}

/** Splits a virtual load id into its route and slot, or returns null for any other id. */
export function parseVirtualLoadId(id: string) {
  const match = VIRTUAL_LOAD_ID.exec(id.trim());
  if (!match) return null;
  const slotAt = atSast(`${match[2]}-${match[3]}-${match[4]}`, `${match[5]}:${match[6]}`);
  return Number.isNaN(slotAt.getTime()) ? null : { routeId: match[1], slotAt };
}

/** A new taxi can be opened for a slot that is one of the route's slots, not in the past and not too far ahead. */
function canOpenSlot(route: Pick<RouteRow, "firstDeparture" | "lastDeparture" | "fillMinutes">, slotAt: Date, now: Date) {
  const date = sastDate(slotAt);
  const today = sastDate(now);
  if (date < today || date > addDays(today, BOOKING_HORIZON_DAYS)) return false;
  if (slotAt.getTime() <= now.getTime()) return false;
  return slotsFor(route, date).some((slot) => slot.getTime() === slotAt.getTime());
}

/** A stop as passengers see it: its own fare, or the taxi's full fare when it has none. */
function stopShape(stop: RouteStop, fullFareCents: number) {
  const fareCents = stop.fareCents ?? fullFareCents;
  return { name: stop.name, fareCents, fare: money(fareCents) };
}

/** The stop of a route with this name, or null for the route's last town or an unknown name. */
function findStop(route: { toCity: string; stops: RouteStop[] }, name: string | undefined) {
  const wanted = name?.trim().toLowerCase();
  if (!wanted || wanted === route.toCity.trim().toLowerCase()) return null;
  return route.stops.find((stop) => stop.name.trim().toLowerCase() === wanted) ?? null;
}

/** The trip shape the app already understands, with the rank details that make it a taxi load. */
function loadShape(
  route: RouteRow,
  load: {
    id: string;
    publicId: string;
    slotAt: Date;
    departureAt: Date;
    seatCapacity: number;
    seatsBooked: number;
    fareCents: number;
    status: string;
    loadNumber: number | null;
    driverName: string | null;
    vehicleRegistration: string | null;
    vehicleColor: string | null;
    departedAt: Date | null;
  },
  now: Date,
  /** The town on the way this taxi was searched for, if any. */
  stop: RouteStop | null = null
) {
  const waiting = WAITING_LOAD_STATUSES.includes(load.status) && !load.departedAt;
  return {
    id: load.publicId,
    databaseId: load.id,
    from: route.fromCity,
    to: route.toCity,
    driver: {
      name: load.vehicleRegistration && load.driverName ? load.driverName : route.associationName,
      // Vaya holds no verification record for rank taxis or their drivers, so it does not claim one.
      verified: false,
      location: route.rankCity,
      profileImageUrl: "",
      vehicle: "Minibus taxi",
      vehicleRegistration: load.vehicleRegistration ?? "",
      vehicleColor: load.vehicleColor ?? "",
    },
    departureAt: load.departureAt.toISOString(),
    seatCapacity: load.seatCapacity,
    seatsBooked: load.seatsBooked,
    availableSeats: Math.max(0, load.seatCapacity - load.seatsBooked),
    fareCents: load.fareCents,
    fare: money(load.fareCents),
    status: load.status,
    rank: {
      routeId: route.publicId,
      association: route.associationName,
      name: route.rankName,
      city: route.rankCity,
      address: route.rankAddress,
      coordinate:
        route.rankLatitude !== null && route.rankLongitude !== null
          ? { latitude: route.rankLatitude, longitude: route.rankLongitude }
          : null,
      dropOff: route.dropOff,
      /** Towns the taxi passes where passengers can get off, in order, with the fare to each. */
      stops: route.stops.map((item) => stopShape(item, load.fareCents)),
      /** Set when the search was for a town on the way: where the passenger gets off and what it costs. */
      stop: stop ? stopShape(stop, load.fareCents) : null,
      loadNumber: load.loadNumber,
      slotAt: load.slotAt.toISOString(),
      bookingFeeCents: route.bookingFeeCents,
      bookingFee: money(route.bookingFeeCents),
      durationMinutes: route.durationMinutes,
      /** The taxi is at the rank taking passengers now. */
      loading: waiting && (load.status === "Boarding" || load.departureAt.getTime() <= now.getTime()),
      /** If booked now: pay online within this many minutes, or be checked in for cash by this time. */
      payWithinMinutes: ONLINE_HOLD_MINUTES,
      cashCheckInBy: waiting ? cashHoldUntil(load.departureAt, now).toISOString() : null,
      cashMaxSeats: CASH_MAX_SEATS,
      taxi: load.vehicleRegistration
        ? { registration: load.vehicleRegistration, driver: load.driverName ?? "" }
        : null,
      departedAt: load.departedAt?.toISOString() ?? null,
    },
  };
}

function virtualLoadShape(route: RouteRow, slotAt: Date, now: Date, stop: RouteStop | null = null) {
  return loadShape(
    route,
    {
      id: "",
      publicId: virtualLoadId(route, slotAt),
      slotAt,
      departureAt: slotAt,
      seatCapacity: route.seatCapacity,
      seatsBooked: 0,
      fareCents: route.fareCents,
      status: "Scheduled",
      loadNumber: null,
      driverName: null,
      vehicleRegistration: null,
      vehicleColor: null,
      departedAt: null,
    },
    now,
    stop
  );
}

function realLoadShape(route: RouteRow, load: LoadRow, now: Date, stop: RouteStop | null = null) {
  return loadShape(route, { ...load, slotAt: load.slotAt ?? load.departureAt }, now, stop);
}

function routesQuery() {
  return getDb()
    .select(routeSelection)
    .from(taxiRoutes)
    .innerJoin(associations, eq(taxiRoutes.associationId, associations.id))
    .innerJoin(ranks, eq(taxiRoutes.rankId, ranks.id));
}

/**
 * Taxi departures passengers can book: for each route and day, the taxi loading for each slot (or
 * a fresh one for a slot nobody has booked yet). Without a date, the next few from now.
 *
 * `to` finds routes that end in that town and routes that pass it: a taxi from Pretoria to
 * Phalaborwa is also a taxi to The Oaks when The Oaks is one of its stops.
 */
export async function searchRankDepartures(input: {
  from?: string;
  to?: string;
  date?: string;
  passengers?: number;
  /** Only taxis leaving from this rank. */
  rankId?: string;
}) {
  const db = getDb();
  const now = new Date();
  const seats = Math.max(1, Math.min(8, input.passengers ?? 1));
  const today = sastDate(now);

  if (input.date !== undefined && input.date !== "" && !isIsoDate(input.date)) return [];
  const dated = isIsoDate(input.date) ? input.date : null;
  if (dated && (dated < today || dated > addDays(today, BOOKING_HORIZON_DAYS))) return [];
  if (!(await rankSalesOpen())) return [];
  await expireDueHolds();

  const routes = await routesQuery().where(
    and(
      eq(taxiRoutes.status, "Active"),
      eq(associations.status, "Active"),
      eq(ranks.status, "Active"),
      ...(input.from?.trim() ? [ilike(taxiRoutes.fromCity, input.from.trim())] : []),
      ...(input.to?.trim()
        ? [
            or(
              ilike(taxiRoutes.toCity, input.to.trim()),
              sql`exists (select 1 from jsonb_array_elements(${taxiRoutes.stops}) as item where lower(item->>'name') = lower(${input.to.trim()}))`
            ),
          ]
        : []),
      ...(input.rankId ? [eq(taxiRoutes.rankId, input.rankId)] : [])
    )
  );
  if (!routes.length) return [];

  const dates = dated ? [dated] : [today, addDays(today, 1)];
  // A day's search lists the whole day; the home screen and "any date" only need what is next.
  const perRoute = dated ? 24 : input.from?.trim() || input.to?.trim() ? 4 : 2;
  const window = { start: dayRange(dates[0]).start, end: dayRange(dates[dates.length - 1]).end };

  const loads = await db
    .select()
    .from(trips)
    .where(
      and(
        inArray(trips.routeId, routes.map((route) => route.id)),
        inArray(trips.status, WAITING_LOAD_STATUSES),
        isNull(trips.departedAt),
        gte(trips.slotAt, window.start),
        lt(trips.slotAt, window.end)
      )
    )
    .orderBy(asc(trips.loadNumber));

  const supply = await supplyFor(db, routes, dates);
  const departures: ReturnType<typeof loadShape>[] = [];
  for (const route of routes) {
    const stop = findStop(route, input.to);
    const offered: ReturnType<typeof loadShape>[] = [];
    for (const date of dates) {
      const day = supply.get(supplyKey(route.id, date));
      if (!day || day.closed) continue;
      for (const slot of slotsFor(route, date)) {
        if (offered.length >= perRoute) break;
        const inSlot = loads.filter((load) => load.routeId === route.id && load.slotAt?.getTime() === slot.getTime());
        const open = inSlot.find(
          (load) => OPEN_LOAD_STATUSES.includes(load.status) && load.seatCapacity - load.seatsBooked >= seats
        );
        if (open) offered.push(realLoadShape(route, open, now, stop));
        // A time nobody has booked is only offered while the rank still has a taxi for it.
        else if (day.used < day.limit && slot.getTime() > now.getTime() && seats <= route.seatCapacity) {
          offered.push(virtualLoadShape(route, slot, now, stop));
        }
      }
    }
    departures.push(...offered);
  }

  return departures.sort((a, b) => a.departureAt.localeCompare(b.departureAt));
}

async function routeByPublicId(publicId: string) {
  const [route] = await routesQuery().where(eq(taxiRoutes.publicId, publicId)).limit(1);
  return route ?? null;
}

/** A taxi load by its id, real (any status) or virtual (a slot that is still open for booking). */
export async function getRankLoad(id: string) {
  const db = getDb();
  const now = new Date();
  const virtual = parseVirtualLoadId(id);

  if (virtual) {
    const route = await routeByPublicId(virtual.routeId);
    if (!route || route.status !== "Active" || route.associationStatus !== "Active" || route.rankStatus !== "Active") return null;
    if (!(await rankSalesOpen())) return null;
    const date = sastDate(virtual.slotAt);
    const day = (await supplyFor(db, [route], [date])).get(supplyKey(route.id, date));
    if (!day || day.closed) return null;
    const [open] = await db
      .select()
      .from(trips)
      .where(
        and(
          eq(trips.routeId, route.id),
          eq(trips.slotAt, virtual.slotAt),
          inArray(trips.status, OPEN_LOAD_STATUSES),
          isNull(trips.departedAt),
          sql`${trips.seatCapacity} > ${trips.seatsBooked}`
        )
      )
      .orderBy(asc(trips.loadNumber))
      .limit(1);
    if (open) return realLoadShape(route, open, now);
    return day.used < day.limit && canOpenSlot(route, virtual.slotAt, now) ? virtualLoadShape(route, virtual.slotAt, now) : null;
  }

  const [load] = await db.select().from(trips).where(eq(trips.publicId, id)).limit(1);
  if (!load?.routeId) return null;
  const [route] = await routesQuery().where(eq(taxiRoutes.id, load.routeId)).limit(1);
  return route ? realLoadShape(route, load, now) : null;
}

/** Whether an id names a taxi load (so booking and lookups take the rank path). */
export async function isRankTripId(id: string) {
  if (parseVirtualLoadId(id)) return true;
  const [load] = await getDb().select({ routeId: trips.routeId }).from(trips).where(eq(trips.publicId, id)).limit(1);
  return Boolean(load?.routeId);
}

/**
 * Books seats on a taxi for a departure slot. The seats go to the taxi already loading for that
 * slot when it has room (the one the passenger was looking at first); otherwise a new taxi is
 * opened for the slot, as long as the rank still has one that day. Paying online guarantees the
 * seat; until then it is held for a short time, and a cash reservation is held until its check-in
 * deadline.
 */
export async function createRankBooking(input: {
  tripId: string;
  seats: number;
  paymentMethod: PaymentMethod;
  expectedFareCents?: number;
  /** The town on the way where the passenger gets off; empty for the route's last town. */
  dropOff?: string;
  passenger: { name: string; email: string; city: string };
}) {
  const seats = Math.max(1, Math.min(8, input.seats));
  const email = input.passenger.email.trim().toLowerCase();
  const virtual = parseVirtualLoadId(input.tripId);
  const cash = input.paymentMethod === "Cash";
  if (cash && seats > CASH_MAX_SEATS) throw new Error("CASH_SEAT_LIMIT");
  // Seats whose hold has run out go back on sale before this passenger is told there is no room.
  await expireDueHolds();

  return withDbTransaction(async (tx) => {
    const now = new Date();
    let routeId: string;
    let slotAt: Date;
    let preferredLoadId: string | null = null;

    if (virtual) {
      const [found] = await tx.select({ id: taxiRoutes.id }).from(taxiRoutes)
        .where(eq(taxiRoutes.publicId, virtual.routeId)).limit(1);
      if (!found) throw new Error("TRIP_UNAVAILABLE");
      routeId = found.id;
      slotAt = virtual.slotAt;
    } else {
      const [found] = await tx.select({ id: trips.id, routeId: trips.routeId, slotAt: trips.slotAt, departureAt: trips.departureAt })
        .from(trips).where(eq(trips.publicId, input.tripId)).limit(1);
      if (!found?.routeId) throw new Error("NOT_RANK_TRIP");
      routeId = found.routeId;
      slotAt = found.slotAt ?? found.departureAt;
      preferredLoadId = found.id;
    }

    // Locking the route makes bookings on it take turns, so two people cannot both open "the next taxi".
    const [route] = await tx.select().from(taxiRoutes).where(eq(taxiRoutes.id, routeId)).for("update");
    if (!route || route.status !== "Active") throw new Error("TRIP_UNAVAILABLE");
    const [association] = await tx.select().from(associations).where(eq(associations.id, route.associationId)).limit(1);
    if (!association || association.status !== "Active") throw new Error("TRIP_UNAVAILABLE");
    const [rank] = await tx.select({ status: ranks.status }).from(ranks).where(eq(ranks.id, route.rankId)).limit(1);
    if (!rank || rank.status !== "Active") throw new Error("TRIP_UNAVAILABLE");
    if (seats > route.seatCapacity) throw new Error("TRIP_UNAVAILABLE");
    const [sales] = await tx.select({ value: appSettings.value }).from(appSettings)
      .where(eq(appSettings.key, RANK_SALES_KEY)).limit(1);
    if (sales?.value !== "on") throw new Error("RANK_SALES_PAUSED");
    const serviceDate = sastDate(slotAt);
    const supply = (await supplyFor(tx, [route], [serviceDate])).get(supplyKey(route.id, serviceDate));
    if (!supply || supply.closed) throw new Error("DATE_CLOSED");

    // Only the columns needed here: the passenger row also holds the profile photo.
    const passengerColumns = { id: passengers.id, name: passengers.name, email: passengers.email, status: passengers.status };
    let [passenger] = await tx.select(passengerColumns).from(passengers).where(eq(passengers.email, email)).limit(1);
    if (!passenger) {
      [passenger] = await tx.insert(passengers)
        .values({ name: input.passenger.name.trim(), email, city: input.passenger.city.trim(), status: "Active" })
        .returning(passengerColumns);
    } else if (passenger.status === "Removed" || passenger.status === "Suspended") {
      throw new Error("PASSENGER_BLOCKED");
    }

    if (cash) {
      const [held] = await tx.select({ count: sql<string>`count(*)` }).from(bookings)
        .innerJoin(trips, eq(bookings.tripId, trips.id))
        .where(
          and(
            eq(bookings.passengerId, passenger.id),
            eq(bookings.status, "Reserved"),
            ne(bookings.paymentStatus, "Paid"),
            isNull(bookings.checkedInAt),
            isNotNull(trips.routeId),
            isNull(trips.departedAt),
            inArray(trips.status, WAITING_LOAD_STATUSES)
          )
        );
      if (Number(held?.count ?? 0) >= CASH_MAX_OPEN_RESERVATIONS) throw new Error("CASH_LIMIT");
    }

    const open = await tx.select().from(trips)
      .where(
        and(
          eq(trips.routeId, route.id),
          eq(trips.slotAt, slotAt),
          inArray(trips.status, OPEN_LOAD_STATUSES),
          isNull(trips.departedAt),
          sql`${trips.seatCapacity} - ${trips.seatsBooked} >= ${seats}`
        )
      )
      .orderBy(asc(trips.loadNumber))
      .for("update");
    let load = open.find((candidate) => candidate.id === preferredLoadId) ?? open[0];

    if (!load) {
      // Every taxi the rank has for the day is already in use: nothing more can be sold.
      if (supply.used >= supply.limit) throw new Error("SOLD_OUT");
      if (!canOpenSlot(route, slotAt, now)) throw new Error("TRIP_UNAVAILABLE");
      const day = dayRange(sastDate(slotAt));
      const [last] = await tx.select({ number: sql<number>`coalesce(max(${trips.loadNumber}), 0)` }).from(trips)
        .where(and(eq(trips.routeId, route.id), gte(trips.slotAt, day.start), lt(trips.slotAt, day.end)));
      [load] = await tx.insert(trips)
        .values({
          publicId: `TX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          fromCity: route.fromCity,
          toCity: route.toCity,
          driverName: association.name,
          departureAt: slotAt,
          slotAt,
          seatCapacity: route.seatCapacity,
          seatsBooked: 0,
          fareCents: route.fareCents,
          status: "Scheduled",
          routeId: route.id,
          loadNumber: Number(last?.number ?? 0) + 1,
        })
        .returning();
    }

    // Getting off on the way: it must be one of the route's stops, and it has its own fare.
    const wanted = input.dropOff?.trim() ?? "";
    const stop = findStop(route, wanted);
    if (wanted && !stop && wanted.toLowerCase() !== route.toCity.trim().toLowerCase()) {
      throw new Error("TRIP_UNAVAILABLE");
    }
    const fareCents = stop?.fareCents ?? load.fareCents;
    if (input.expectedFareCents !== undefined && input.expectedFareCents !== fareCents) {
      throw new Error("TRIP_UNAVAILABLE");
    }

    const seatsBooked = load.seatsBooked + seats;
    await tx.update(trips)
      .set({ seatsBooked, status: seatsBooked >= load.seatCapacity ? "Full" : load.status, updatedAt: now })
      .where(eq(trips.id, load.id));

    const online = !cash;
    const bookingFeeCents = online ? route.bookingFeeCents * seats : 0;
    const holdExpiresAt = online
      ? new Date(now.getTime() + ONLINE_HOLD_MINUTES * 60_000)
      : cashHoldUntil(load.departureAt, now);
    const [booking] = await tx.insert(bookings)
      .values({
        publicId: `BK-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        tripId: load.id,
        passengerId: passenger.id,
        seats,
        amountCents: fareCents * seats + bookingFeeCents,
        bookingFeeCents,
        dropOffStop: stop?.name ?? null,
        paymentMethod: input.paymentMethod,
        paymentStatus: online ? "Pending" : "Pay at rank",
        status: online ? "Awaiting payment" : "Reserved",
        holdExpiresAt,
        promisedAt: new Date(Math.max(load.departureAt.getTime(), now.getTime())),
      })
      .returning();

    await tx.update(passengers)
      .set({ tripsCount: sql`${passengers.tripsCount} + 1`, updatedAt: now })
      .where(eq(passengers.id, passenger.id));

    await tx.insert(activityLogs).values({
      eventType: "booking_created",
      title: online ? "Taxi seat booked" : "Taxi seat reserved (cash at rank)",
      detail: `${booking.publicId} · ${route.fromCity} → ${route.toCity} · ${association.name}`,
      metadata: {
        bookingId: booking.id,
        booking: booking.publicId,
        passengerId: passenger.id,
        tripId: load.id,
        publicId: load.publicId,
        routeId: route.id,
        paymentMethod: input.paymentMethod,
      },
    });

    return {
      id: booking.publicId,
      status: booking.status,
      paymentStatus: booking.paymentStatus,
      paymentMethod: booking.paymentMethod,
      seats: booking.seats,
      amountCents: booking.amountCents,
      amount: money(booking.amountCents),
      bookingFeeCents: booking.bookingFeeCents,
      holdExpiresAt: holdExpiresAt.toISOString(),
      dropOff: stop?.name ?? null,
      trip: {
        id: load.publicId,
        route: `${route.fromCity} → ${stop?.name ?? route.toCity}`,
        departureAt: load.departureAt.toISOString(),
      },
      passenger: { id: passenger.id, name: passenger.name, email: passenger.email },
    };
  });
}

/** Whether new taxi seats can be booked at all. Off until an admin turns it on. */
export async function rankSalesOpen() {
  const [row] = await getDb().select({ value: appSettings.value }).from(appSettings)
    .where(eq(appSettings.key, RANK_SALES_KEY)).limit(1);
  return row?.value === "on";
}

/** Turns new taxi bookings on or off everywhere. Tickets, payments and the rank screens are not affected. */
export async function setRankSales(open: boolean) {
  const db = getDb();
  const value = open ? "on" : "paused";
  await db.insert(appSettings).values({ key: RANK_SALES_KEY, value })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
  await db.insert(activityLogs).values({
    eventType: "rank_sales",
    title: open ? "Taxi seat sales turned on" : "Taxi seat sales paused",
    detail: open ? "Passengers can book taxi seats" : "No new taxi seats can be booked",
    metadata: { open },
  });
  return { open };
}

type Reader = Pick<ReturnType<typeof getDb>, "select">;
type DaySupply = { limit: number; used: number; closed: boolean };

function supplyKey(routeId: string, date: string) {
  return `${routeId}|${date}`;
}

/**
 * For each route and day: how many taxis the rank has published (the route's normal number, or
 * that date's own), how many are already in use, and whether the date is closed. Taxis a marshal
 * opened count too: they are real vehicles.
 */
async function supplyFor(reader: Reader, routes: { id: string; dailyTaxis: number }[], dates: string[]) {
  const supply = new Map<string, DaySupply>();
  if (!routes.length || !dates.length) return supply;
  const routeIds = routes.map((route) => route.id);
  const days = [...dates].sort();
  const window = { start: dayRange(days[0]).start, end: dayRange(days[days.length - 1]).end };

  const overrides = await reader.select().from(routeServiceDays)
    .where(and(inArray(routeServiceDays.routeId, routeIds), inArray(routeServiceDays.serviceDate, days)));
  const loads = await reader.select({ routeId: trips.routeId, slotAt: trips.slotAt }).from(trips)
    .where(
      and(
        inArray(trips.routeId, routeIds),
        gte(trips.slotAt, window.start),
        lt(trips.slotAt, window.end),
        ne(trips.status, "Cancelled")
      )
    );

  for (const route of routes) {
    for (const date of days) {
      const override = overrides.find((row) => row.routeId === route.id && row.serviceDate === date);
      supply.set(supplyKey(route.id, date), {
        limit: Math.max(0, override?.taxis ?? route.dailyTaxis),
        used: loads.filter((load) => load.routeId === route.id && load.slotAt && sastDate(load.slotAt) === date).length,
        closed: Boolean(override?.closed),
      });
    }
  }
  return supply;
}

/**
 * Releases taxi seats whose hold has run out: online bookings not paid in time and cash
 * reservations not checked in by their deadline. Safe to call often and to run twice at once:
 * each taxi is locked and every booking is checked again before it is released.
 */
export async function expireDueHolds(max = 100) {
  const overdue = (now: Date) => {
    const at = now.toISOString();
    return and(
      inArray(bookings.status, ["Awaiting payment", "Reserved"]),
      ne(bookings.paymentStatus, "Paid"),
      isNull(bookings.checkedInAt),
      isNotNull(bookings.holdExpiresAt),
      sql`${bookings.holdExpiresAt} + (case when ${bookings.paymentMethod} = 'Online' then ${ONLINE_GRACE_MINUTES} else 0 end) * interval '1 minute' < ${at}::timestamptz`
    );
  };

  const due = await getDb()
    .select({ tripId: bookings.tripId })
    .from(bookings)
    .innerJoin(trips, eq(bookings.tripId, trips.id))
    .where(and(isNotNull(trips.routeId), isNull(trips.departedAt), inArray(trips.status, WAITING_LOAD_STATUSES), overdue(new Date())))
    .limit(max);
  if (!due.length) return 0;

  let expired = 0;
  for (const tripId of new Set(due.map((row) => row.tripId))) {
    expired += await withDbTransaction(async (tx) => {
      const now = new Date();
      const [load] = await tx.select().from(trips).where(eq(trips.id, tripId)).for("update");
      if (!load || load.departedAt || !WAITING_LOAD_STATUSES.includes(load.status)) return 0;
      const rows = await tx.select().from(bookings).where(and(eq(bookings.tripId, tripId), overdue(now))).for("update");
      if (!rows.length) return 0;

      const seats = rows.reduce((sum, row) => sum + row.seats, 0);
      const seatsBooked = Math.max(load.walkUpSeats, load.seatsBooked - seats);
      await tx.update(bookings)
        .set({ status: "Cancelled", closedReason: "Expired", updatedAt: now })
        .where(inArray(bookings.id, rows.map((row) => row.id)));
      await tx.update(trips)
        .set({
          seatsBooked,
          status: load.status === "Full" && seatsBooked < load.seatCapacity ? reopenedStatus(load, now) : load.status,
          updatedAt: now,
        })
        .where(eq(trips.id, load.id));
      await tx.insert(activityLogs).values(
        rows.map((row) => ({
          eventType: "booking_expired",
          title: row.paymentMethod === "Cash" ? "Cash seat released: not checked in on time" : "Seat released: not paid in time",
          detail: `${row.publicId} · ${load.fromCity} → ${load.toCity}`,
          metadata: {
            bookingId: row.id,
            booking: row.publicId,
            tripId: load.id,
            publicId: load.publicId,
            seats: row.seats,
            holdExpiresAt: row.holdExpiresAt?.toISOString(),
          },
        }))
      );
      return rows.length;
    });
  }
  return expired;
}

/**
 * Closes taxi trips that should have arrived by now (left longer ago than the route takes), so
 * they move to past trips. This is not proof of arrival: only a marshal's "arrived" sets
 * `arrivedAt`. Safe to call often: it does nothing when there is nothing to close.
 */
export async function completeArrivedLoads() {
  const db = getDb();
  const arrived = await db
    .select({ id: trips.id })
    .from(trips)
    .innerJoin(taxiRoutes, eq(trips.routeId, taxiRoutes.id))
    .where(
      and(
        eq(trips.status, "In progress"),
        isNotNull(trips.departedAt),
        sql`${trips.departedAt} + ${taxiRoutes.durationMinutes} * interval '1 minute' < now()`
      )
    )
    .limit(50);
  if (!arrived.length) return 0;

  const ids = arrived.map((load) => load.id);
  await withDbTransaction(async (tx) => {
    const now = new Date();
    await tx.update(trips).set({ status: "Completed", updatedAt: now })
      .where(and(inArray(trips.id, ids), eq(trips.status, "In progress")));
    await tx.update(bookings).set({ status: "Completed", updatedAt: now })
      .where(and(inArray(bookings.tripId, ids), notInArray(bookings.status, ["Cancelled", "Missed"])));
  });
  return ids.length;
}

/**
 * Releases unpaid seats on trips whose leaving time has passed: nobody can pay for a ride that is
 * gone. Covers private rides, and taxi seats booked before seats had a hold deadline (seats with
 * a deadline are released by `expireDueHolds`).
 */
export async function releaseUnpaidAfterDeparture(max = 200) {
  const overdue = and(
    inArray(bookings.status, ["Awaiting payment", "Reserved"]),
    ne(bookings.paymentStatus, "Paid"),
    isNull(bookings.checkedInAt),
    isNull(bookings.holdExpiresAt)
  );
  const due = await getDb()
    .select({ tripId: bookings.tripId })
    .from(bookings)
    .innerJoin(trips, eq(bookings.tripId, trips.id))
    .where(and(overdue, sql`${trips.departureAt} <= now()`))
    .limit(max);
  if (!due.length) return 0;

  let released = 0;
  for (const tripId of new Set(due.map((row) => row.tripId))) {
    released += await withDbTransaction(async (tx) => {
      const now = new Date();
      const [trip] = await tx.select().from(trips).where(eq(trips.id, tripId)).for("update");
      if (!trip || trip.departureAt.getTime() > now.getTime()) return 0;
      const rows = await tx.select().from(bookings).where(and(eq(bookings.tripId, tripId), overdue)).for("update");
      if (!rows.length) return 0;

      const seats = rows.reduce((sum, row) => sum + row.seats, 0);
      await tx.update(bookings)
        .set({ status: "Cancelled", closedReason: "Expired", updatedAt: now })
        .where(inArray(bookings.id, rows.map((row) => row.id)));
      await tx.update(trips)
        .set({ seatsBooked: Math.max(trip.walkUpSeats, trip.seatsBooked - seats), updatedAt: now })
        .where(eq(trips.id, trip.id));
      await tx.insert(activityLogs).values(
        rows.map((row) => ({
          eventType: "booking_expired",
          title: "Unpaid seat released: the trip's leaving time passed",
          detail: `${row.publicId} · ${trip.fromCity} → ${trip.toCity}`,
          metadata: { bookingId: row.id, booking: row.publicId, tripId: trip.id, publicId: trip.publicId, seats: row.seats },
        }))
      );
      return rows.length;
    });
  }
  return released;
}

/**
 * Closes trips that nobody ended: a ride the driver never completed, or a taxi the rank never
 * sent off in the app, long after its leaving time. They move to past trips. Paid seats are
 * closed as travelled; a passenger who did not travel contacts support. Unpaid seats were
 * already released.
 */
export async function closeAbandonedTrips(max = 50) {
  const stale = await getDb()
    .select({ id: trips.id })
    .from(trips)
    .where(
      and(
        inArray(trips.status, WAITING_LOAD_STATUSES),
        isNull(trips.departedAt),
        sql`${trips.departureAt} + ${ABANDONED_AFTER_HOURS} * interval '1 hour' < now()`
      )
    )
    .limit(max);
  if (!stale.length) return 0;

  const ids = stale.map((trip) => trip.id);
  return withDbTransaction(async (tx) => {
    const now = new Date();
    const closed = await tx.update(trips).set({ status: "Completed", updatedAt: now })
      .where(and(inArray(trips.id, ids), inArray(trips.status, WAITING_LOAD_STATUSES), isNull(trips.departedAt)))
      .returning({ id: trips.id, publicId: trips.publicId, fromCity: trips.fromCity, toCity: trips.toCity });
    if (!closed.length) return 0;
    await tx.update(bookings).set({ status: "Completed", updatedAt: now })
      .where(and(inArray(bookings.tripId, closed.map((trip) => trip.id)), notInArray(bookings.status, CLOSED_BOOKING_STATUSES)));
    await tx.insert(activityLogs).values(
      closed.map((trip) => ({
        eventType: "trip_auto_closed",
        title: "Trip closed automatically: nobody ended it",
        detail: `${trip.publicId} · ${trip.fromCity} → ${trip.toCity}`,
        metadata: { tripId: trip.id, publicId: trip.publicId, afterHours: ABANDONED_AFTER_HOURS },
      }))
    );
    return closed.length;
  });
}

/**
 * Everything that keeps trips and seats truthful as time passes. Safe to call often: each step
 * does nothing when there is nothing to do. Unpaid seats are released before trips are closed,
 * so a seat nobody paid for never ends up as a completed journey.
 */
export async function runTripHousekeeping(max = 100) {
  const expired = await expireDueHolds(max);
  const released = await releaseUnpaidAfterDeparture();
  const arrived = await completeArrivedLoads();
  const closed = await closeAbandonedTrips();
  return { expired, released, arrived, closed };
}

/**
 * The ranks passengers can travel from, with where each one goes: the last town of every route,
 * the towns it passes, the fare and the rank's hours. Only what is active is listed.
 */
export async function getPublicRanks() {
  const db = getDb();
  const [rankRows, routeRows, open] = await Promise.all([
    db
      .select({
        id: ranks.id,
        name: ranks.name,
        city: ranks.city,
        address: ranks.address,
        latitude: ranks.latitude,
        longitude: ranks.longitude,
        association: associations.name,
      })
      .from(ranks)
      .innerJoin(associations, eq(ranks.associationId, associations.id))
      .where(and(eq(ranks.status, "Active"), eq(associations.status, "Active")))
      .orderBy(asc(ranks.city), asc(ranks.name)),
    db.select().from(taxiRoutes).where(eq(taxiRoutes.status, "Active")).orderBy(asc(taxiRoutes.toCity)),
    rankSalesOpen(),
  ]);

  return rankRows
    .map((rank) => ({
      id: rank.id,
      name: rank.name,
      city: rank.city,
      address: rank.address,
      association: rank.association,
      coordinate:
        rank.latitude !== null && rank.longitude !== null ? { latitude: rank.latitude, longitude: rank.longitude } : null,
      routes: routeRows
        .filter((route) => route.rankId === rank.id)
        .map((route) => ({
          id: route.publicId,
          from: route.fromCity,
          to: route.toCity,
          dropOff: route.dropOff,
          stops: route.stops.map((stop) => stopShape(stop, route.fareCents)),
          fareCents: route.fareCents,
          fare: money(route.fareCents),
          firstDeparture: route.firstDeparture,
          lastDeparture: route.lastDeparture,
          durationMinutes: route.durationMinutes,
          /** Seats can be booked in the app: sales are on and the rank has published taxis for the route. */
          bookable: open && route.dailyTaxis > 0,
        })),
    }))
    .filter((rank) => rank.routes.length > 0);
}

// ---------------------------------------------------------------------------------------------
// Queue marshals
// ---------------------------------------------------------------------------------------------

async function staffByEmail(email: string) {
  const [staff] = await getDb()
    .select({
      id: rankStaff.id,
      name: rankStaff.name,
      email: rankStaff.email,
      role: rankStaff.role,
      status: rankStaff.status,
      associationId: rankStaff.associationId,
      rankId: rankStaff.rankId,
      associationName: associations.name,
      associationStatus: associations.status,
    })
    .from(rankStaff)
    .innerJoin(associations, eq(rankStaff.associationId, associations.id))
    .where(eq(rankStaff.email, email.trim().toLowerCase()))
    .limit(1);
  return staff && staff.status === "Active" && staff.associationStatus === "Active" ? staff : null;
}

type Staff = NonNullable<Awaited<ReturnType<typeof staffByEmail>>>;

function staffCanWork(staff: Staff, route: { associationId: string; rankId: string }) {
  return route.associationId === staff.associationId && (!staff.rankId || staff.rankId === route.rankId);
}

function loadSummary(
  load: LoadRow,
  stats: { checkedIn: number; paidOnline: number; cash: number; unpaid: number; cashCents: number; onlineCents: number } | undefined
) {
  return {
    id: load.publicId,
    loadNumber: load.loadNumber ?? 0,
    slotAt: (load.slotAt ?? load.departureAt).toISOString(),
    departureAt: load.departureAt.toISOString(),
    departedAt: load.departedAt?.toISOString() ?? null,
    /** Only set when a marshal confirmed the arrival; a trip closed by time alone has none. */
    arrivedAt: load.arrivedAt?.toISOString() ?? null,
    status: load.status,
    seatCapacity: load.seatCapacity,
    seatsBooked: load.seatsBooked,
    walkUpSeats: load.walkUpSeats,
    /** Seats that are checked in or walked up, so physically in the taxi. */
    seatsOnBoard: load.walkUpSeats + (stats?.checkedIn ?? 0),
    paidOnlineSeats: stats?.paidOnline ?? 0,
    cashSeats: stats?.cash ?? 0,
    unpaidSeats: stats?.unpaid ?? 0,
    /** Cash the marshal has taken for this taxi: walk-ups plus cash bookings checked in. */
    cashCollectedCents: load.walkUpSeats * load.fareCents + (stats?.cashCents ?? 0),
    onlineFareCents: stats?.onlineCents ?? 0,
    fareCents: load.fareCents,
    registration: load.vehicleRegistration ?? "",
    driverName: load.vehicleRegistration ? load.driverName : "",
  };
}

async function bookingStats(loadIds: string[]) {
  if (!loadIds.length) return new Map<string, Parameters<typeof loadSummary>[1]>();
  const rows = await getDb()
    .select({
      tripId: bookings.tripId,
      checkedIn: sql<string>`coalesce(sum(case when ${bookings.checkedInAt} is not null then ${bookings.seats} else 0 end), 0)`,
      paidOnline: sql<string>`coalesce(sum(case when ${bookings.paymentMethod} = 'Online' and ${bookings.paymentStatus} = 'Paid' then ${bookings.seats} else 0 end), 0)`,
      cash: sql<string>`coalesce(sum(case when ${bookings.paymentMethod} = 'Cash' then ${bookings.seats} else 0 end), 0)`,
      unpaid: sql<string>`coalesce(sum(case when ${bookings.paymentStatus} <> 'Paid' then ${bookings.seats} else 0 end), 0)`,
      cashCents: sql<string>`coalesce(sum(case when ${bookings.paymentMethod} = 'Cash' and ${bookings.paymentStatus} = 'Paid' then ${bookings.amountCents} else 0 end), 0)`,
      onlineCents: sql<string>`coalesce(sum(case when ${bookings.paymentMethod} = 'Online' and ${bookings.paymentStatus} = 'Paid' then ${bookings.amountCents} - ${bookings.bookingFeeCents} else 0 end), 0)`,
    })
    .from(bookings)
    .where(and(inArray(bookings.tripId, loadIds), ne(bookings.status, "Cancelled")))
    .groupBy(bookings.tripId);
  return new Map(
    rows.map((row) => [
      row.tripId,
      {
        checkedIn: Number(row.checkedIn),
        paidOnline: Number(row.paidOnline),
        cash: Number(row.cash),
        unpaid: Number(row.unpaid),
        cashCents: Number(row.cashCents),
        onlineCents: Number(row.onlineCents),
      },
    ])
  );
}

/** The marshal's day: their routes, each with its taxis for the date (today by default) and the takings. */
export async function getMarshalDashboard(email: string, date?: string) {
  const staff = await staffByEmail(email);
  if (!staff) return null;
  await runTripHousekeeping();

  const db = getDb();
  const now = new Date();
  const day = isIsoDate(date) ? date : sastDate(now);
  const range = dayRange(day);

  const staffRoutes = await routesQuery()
    .where(
      and(
        eq(taxiRoutes.associationId, staff.associationId),
        ...(staff.rankId ? [eq(taxiRoutes.rankId, staff.rankId)] : [])
      )
    )
    .orderBy(asc(taxiRoutes.toCity));

  const loads = staffRoutes.length
    ? await db.select().from(trips)
        .where(
          and(
            inArray(trips.routeId, staffRoutes.map((route) => route.id)),
            gte(trips.slotAt, range.start),
            lt(trips.slotAt, range.end),
            ne(trips.status, "Cancelled")
          )
        )
        .orderBy(asc(trips.departureAt), asc(trips.loadNumber))
    : [];
  // A paused route still shows while it has taxis that day: its booked passengers must be served.
  const routes = staffRoutes.filter(
    (route) => route.status === "Active" || loads.some((load) => load.routeId === route.id)
  );
  const stats = await bookingStats(loads.map((load) => load.id));
  const supply = await supplyFor(db, routes, [day]);

  const routeViews = routes.map((route) => {
    const routeLoads = loads.filter((load) => load.routeId === route.id).map((load) => loadSummary(load, stats.get(load.id)));
    const left = routeLoads.filter((load) => load.departedAt);
    return {
      id: route.publicId,
      from: route.fromCity,
      to: route.toCity,
      rank: route.rankName,
      fareCents: route.fareCents,
      fare: money(route.fareCents),
      seatCapacity: route.seatCapacity,
      /** False when the route is paused: its taxis are served, but no new one can be opened. */
      open: route.status === "Active",
      /** Taxis the rank has published for the day, and how many are in use. */
      supply: supply.get(supplyKey(route.id, day)) ?? { limit: 0, used: 0, closed: false },
      loads: routeLoads,
      totals: {
        taxisDeparted: left.length,
        passengers: left.reduce((sum, load) => sum + load.seatsBooked, 0),
        cashCollectedCents: routeLoads.reduce((sum, load) => sum + load.cashCollectedCents, 0),
        onlineFareCents: routeLoads.reduce((sum, load) => sum + load.onlineFareCents, 0),
      },
    };
  });

  return {
    marshal: { name: staff.name, role: staff.role, association: staff.associationName },
    date: day,
    routes: routeViews,
  };
}

/** Whether this signed-in person runs a rank, and for whom. Used to show the marshal entry in the app. */
export async function getRankStaffProfile(email: string) {
  const staff = await staffByEmail(email);
  return staff ? { name: staff.name, role: staff.role, association: staff.associationName } : null;
}

async function loadForStaff(staff: Staff, loadPublicId: string) {
  const db = getDb();
  const [load] = await db.select().from(trips).where(eq(trips.publicId, loadPublicId)).limit(1);
  if (!load?.routeId) return null;
  const [route] = await routesQuery().where(eq(taxiRoutes.id, load.routeId)).limit(1);
  if (!route || !staffCanWork(staff, route)) return null;
  return { load, route };
}

/** One taxi with its passenger list, for loading and checking in at the rank. */
export async function getMarshalLoad(email: string, loadPublicId: string) {
  const staff = await staffByEmail(email);
  if (!staff) return null;
  await expireDueHolds();
  const found = await loadForStaff(staff, loadPublicId);
  if (!found) return null;

  const now = new Date();
  const stats = await bookingStats([found.load.id]);
  const manifest = await getDb()
    .select({
      id: bookings.publicId,
      name: passengers.name,
      phone: passengers.phone,
      seats: bookings.seats,
      amountCents: bookings.amountCents,
      bookingFeeCents: bookings.bookingFeeCents,
      paymentMethod: bookings.paymentMethod,
      paymentStatus: bookings.paymentStatus,
      status: bookings.status,
      checkedInAt: bookings.checkedInAt,
      holdExpiresAt: bookings.holdExpiresAt,
      promisedAt: bookings.promisedAt,
      movedAt: bookings.movedAt,
      dropOffStop: bookings.dropOffStop,
    })
    .from(bookings)
    .innerJoin(passengers, eq(bookings.passengerId, passengers.id))
    .where(and(eq(bookings.tripId, found.load.id), ne(bookings.status, "Cancelled")))
    .orderBy(asc(bookings.createdAt));

  // What sending the taxi off right now would do to everyone who is not checked in.
  const leaving = { movingSeats: 0, releasedSeats: 0, missedSeats: 0 };
  for (const row of manifest) {
    if (row.checkedInAt || CLOSED_BOOKING_STATUSES.includes(row.status)) continue;
    if (now.getTime() < bookingDueAt(row, found.load).getTime()) leaving.movingSeats += row.seats;
    else if (row.paymentStatus === "Paid") leaving.missedSeats += row.seats;
    else leaving.releasedSeats += row.seats;
  }

  return {
    load: loadSummary(found.load, stats.get(found.load.id)),
    leaving,
    route: {
      id: found.route.publicId,
      from: found.route.fromCity,
      to: found.route.toCity,
      rank: found.route.rankName,
      fare: money(found.load.fareCents),
    },
    passengers: manifest.map((row) => {
      const paid = row.paymentStatus === "Paid";
      // What the marshal still has to collect: the fare only, never the online booking fee.
      const dueCents = paid ? 0 : row.amountCents - row.bookingFeeCents;
      const dueAt = bookingDueAt(row, found.load);
      return {
        id: row.id,
        name: row.name,
        phone: row.phone ?? "",
        seats: row.seats,
        paymentMethod: row.paymentMethod,
        paid,
        dueCents,
        due: money(dueCents),
        status: row.status,
        checkedInAt: row.checkedInAt?.toISOString() ?? null,
        /** When this passenger must be checked in by, and whether that time has passed. */
        dueAt: dueAt.toISOString(),
        late: !row.checkedInAt && now.getTime() >= dueAt.getTime(),
        moved: Boolean(row.movedAt),
        /** The town on the way where this passenger gets off; null for the last town. */
        dropOff: row.dropOffStop ?? null,
      };
    }),
  };
}

function round5(minutes: number) {
  return Math.max(5, Math.round(minutes / 5) * 5);
}

/**
 * Opens a taxi for people at the rank right now (no online booking needed). Reuses an empty taxi
 * that is already open on the route, so a double tap does not create two.
 */
export async function openMarshalLoad(email: string, routePublicId: string) {
  const staff = await staffByEmail(email);
  if (!staff) throw new Error("NOT_MARSHAL");

  return withDbTransaction(async (tx) => {
    const now = new Date();
    const [route] = await tx.select().from(taxiRoutes).where(eq(taxiRoutes.publicId, routePublicId)).for("update");
    if (!route || route.status !== "Active" || !staffCanWork(staff, route)) throw new Error("ROUTE_NOT_FOUND");

    const today = sastDate(now);
    const day = dayRange(today);
    const [empty] = await tx.select().from(trips)
      .where(
        and(
          eq(trips.routeId, route.id),
          gte(trips.slotAt, day.start),
          lt(trips.slotAt, day.end),
          inArray(trips.status, OPEN_LOAD_STATUSES),
          isNull(trips.departedAt),
          eq(trips.seatsBooked, 0)
        )
      )
      .orderBy(asc(trips.slotAt))
      .limit(1);
    if (empty) return { id: empty.publicId, created: false };

    // The slot now falls in: the latest one that has started, or the first of the day before opening time.
    const slots = slotsFor(route, today);
    const started = slots.filter((slot) => slot.getTime() <= now.getTime());
    const slotAt = started[started.length - 1] ?? slots[0];
    const estimate = new Date(Math.max(slotAt.getTime(), now.getTime() + round5(route.fillMinutes / 2) * 60_000));
    const [last] = await tx.select({ number: sql<number>`coalesce(max(${trips.loadNumber}), 0)` }).from(trips)
      .where(and(eq(trips.routeId, route.id), gte(trips.slotAt, day.start), lt(trips.slotAt, day.end)));

    const [load] = await tx.insert(trips)
      .values({
        publicId: `TX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        fromCity: route.fromCity,
        toCity: route.toCity,
        driverName: staff.associationName,
        departureAt: estimate,
        slotAt,
        seatCapacity: route.seatCapacity,
        seatsBooked: 0,
        fareCents: route.fareCents,
        status: "Boarding",
        routeId: route.id,
        loadNumber: Number(last?.number ?? 0) + 1,
      })
      .returning();

    await tx.insert(activityLogs).values({
      eventType: "rank_load_opened",
      title: "Marshal opened a taxi",
      detail: `${load.publicId} · ${route.fromCity} → ${route.toCity}`,
      metadata: { tripId: load.id, publicId: load.publicId, routeId: route.id, staffId: staff.id },
    });
    return { id: load.publicId, created: true };
  });
}

/** Everything a marshal does to a taxi at the rank. Each call is one action, applied atomically. */
export async function applyMarshalAction(email: string, loadPublicId: string, action: MarshalAction) {
  const staff = await staffByEmail(email);
  if (!staff) throw new Error("NOT_MARSHAL");

  return withDbTransaction(async (tx) => {
    const now = new Date();
    const [found] = await tx.select({ routeId: trips.routeId }).from(trips).where(eq(trips.publicId, loadPublicId)).limit(1);
    if (!found?.routeId) throw new Error("LOAD_NOT_FOUND");
    // Locks are always taken route first, then taxi, then booking, as a booking does, so two
    // actions can never wait on each other. Only leaving needs the route: it may open the next taxi.
    const routeRows = action.type === "depart"
      ? await tx.select().from(taxiRoutes).where(eq(taxiRoutes.id, found.routeId)).for("update")
      : await tx.select().from(taxiRoutes).where(eq(taxiRoutes.id, found.routeId)).limit(1);
    const route = routeRows[0];
    if (!route || !staffCanWork(staff, route)) throw new Error("LOAD_NOT_FOUND");
    const [load] = await tx.select().from(trips).where(eq(trips.publicId, loadPublicId)).for("update");
    if (!load?.routeId) throw new Error("LOAD_NOT_FOUND");

    const waiting = WAITING_LOAD_STATUSES.includes(load.status) && !load.departedAt;
    const log = (title: string, extra: Record<string, unknown> = {}) =>
      tx.insert(activityLogs).values({
        eventType: "rank_load_action",
        title,
        detail: `${load.publicId} · ${route.fromCity} → ${route.toCity}`,
        metadata: { tripId: load.id, publicId: load.publicId, routeId: route.id, staffId: staff.id, action: action.type, ...extra },
      });
    /** Full when every seat is taken; otherwise back to what it was before it filled. */
    const statusFor = (seatsBooked: number) =>
      seatsBooked >= load.seatCapacity ? "Full" : load.status === "Full" ? reopenedStatus(load, now) : load.status;

    const bookingOnLoad = async (bookingPublicId: string) => {
      const [booking] = await tx.select().from(bookings)
        .where(and(eq(bookings.publicId, bookingPublicId), eq(bookings.tripId, load.id)))
        .for("update");
      if (!booking || booking.status === "Cancelled") throw new Error("BOOKING_NOT_FOUND");
      return booking;
    };

    switch (action.type) {
      case "arrive": {
        if (load.status !== "In progress") throw new Error("LOAD_CLOSED");
        await tx.update(trips).set({ status: "Completed", arrivedAt: now, updatedAt: now }).where(eq(trips.id, load.id));
        await tx.update(bookings).set({ status: "Completed", updatedAt: now })
          .where(and(eq(bookings.tripId, load.id), notInArray(bookings.status, ["Cancelled", "Missed"])));
        await log("Taxi arrival confirmed");
        return { id: load.publicId };
      }
      case "assign": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        await tx.update(trips)
          .set({
            vehicleRegistration: action.registration.trim().toUpperCase().slice(0, 30),
            driverName: action.driverName.trim().slice(0, 160) || staff.associationName,
            updatedAt: now,
          })
          .where(eq(trips.id, load.id));
        await log("Taxi assigned", { registration: action.registration });
        return { id: load.publicId };
      }
      case "estimate": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const minutes = Math.max(0, Math.min(360, Math.round(action.minutes)));
        const departureAt = new Date(now.getTime() + minutes * 60_000);
        await tx.update(trips).set({ departureAt, updatedAt: now }).where(eq(trips.id, load.id));
        // A later time gives waiting passengers longer. An earlier one never takes time away from
        // them: they keep the time they were told when they booked.
        const leaves = departureAt.toISOString();
        const checkInBy = new Date(departureAt.getTime() - CASH_CHECK_IN_MINUTES * 60_000).toISOString();
        await tx.update(bookings)
          .set({ promisedAt: sql`greatest(coalesce(${bookings.promisedAt}, ${leaves}::timestamptz), ${leaves}::timestamptz)` })
          .where(and(eq(bookings.tripId, load.id), notInArray(bookings.status, CLOSED_BOOKING_STATUSES)));
        await tx.update(bookings)
          .set({ holdExpiresAt: sql`greatest(${bookings.holdExpiresAt}, ${checkInBy}::timestamptz)` })
          .where(
            and(
              eq(bookings.tripId, load.id),
              eq(bookings.status, "Reserved"),
              ne(bookings.paymentStatus, "Paid"),
              isNull(bookings.checkedInAt),
              isNotNull(bookings.holdExpiresAt)
            )
          );
        await log("Leaving time updated", { minutes, departureAt: leaves, was: load.departureAt.toISOString() });
        return { id: load.publicId };
      }
      case "boarding": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        if (load.status !== "Full") {
          await tx.update(trips).set({ status: "Boarding", updatedAt: now }).where(eq(trips.id, load.id));
        }
        await log("Taxi started loading");
        return { id: load.publicId };
      }
      case "walk-up": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const change = Math.trunc(action.seats);
        const walkUpSeats = load.walkUpSeats + change;
        const seatsBooked = load.seatsBooked + change;
        if (!change || walkUpSeats < 0) throw new Error("INVALID_ACTION");
        if (seatsBooked > load.seatCapacity) throw new Error("LOAD_FULL");
        await tx.update(trips)
          .set({ walkUpSeats, seatsBooked, status: statusFor(seatsBooked), updatedAt: now })
          .where(eq(trips.id, load.id));
        await log(change > 0 ? "Walk-up passenger added" : "Walk-up passenger removed", {
          seats: change,
          walkUpSeats,
          cashCents: change * load.fareCents,
        });
        return { id: load.publicId };
      }
      case "check-in": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const booking = await bookingOnLoad(action.bookingId);
        if (booking.paymentStatus !== "Paid") {
          // Paid to the marshal in cash: the fare the passenger was quoted, without the online
          // booking fee. An online checkout that settles later is then flagged as a duplicate for
          // refund by the payment code.
          const fareCents = booking.amountCents - booking.bookingFeeCents;
          const receipt = `CASH-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
          await tx.insert(payments).values({
            publicId: receipt,
            bookingId: booking.id,
            amountCents: fareCents,
            method: "Cash",
            status: "Settled",
          });
          await tx.update(bookings)
            .set({
              paymentMethod: "Cash",
              paymentStatus: "Paid",
              amountCents: fareCents,
              bookingFeeCents: 0,
              status: "Confirmed",
              checkedInAt: now,
              updatedAt: now,
            })
            .where(eq(bookings.id, booking.id));
          await log("Passenger checked in, cash received", {
            booking: booking.publicId,
            seats: booking.seats,
            cashCents: fareCents,
            payment: receipt,
          });
        } else {
          await tx.update(bookings)
            .set({ status: "Confirmed", checkedInAt: now, updatedAt: now })
            .where(eq(bookings.id, booking.id));
          await log("Passenger checked in", { booking: booking.publicId, seats: booking.seats, cashCents: 0 });
        }
        return { id: load.publicId };
      }
      case "undo-check-in": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const booking = await bookingOnLoad(action.bookingId);
        // Only the boarding is undone. Money already taken stays on record: giving it back is a
        // refund, which an admin does.
        await tx.update(bookings).set({ checkedInAt: null, updatedAt: now }).where(eq(bookings.id, booking.id));
        await log("Check-in undone", { booking: booking.publicId, seats: booking.seats });
        return { id: load.publicId };
      }
      case "release": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const booking = await bookingOnLoad(action.bookingId);
        // A seat that was paid for is never given away here; that needs a refund by an admin.
        if (booking.paymentStatus === "Paid" || booking.checkedInAt) throw new Error("BOOKING_CANNOT_RELEASE");
        const seatsBooked = Math.max(0, load.seatsBooked - booking.seats);
        await tx.update(bookings).set({ status: "Cancelled", closedReason: "Marshal", updatedAt: now })
          .where(eq(bookings.id, booking.id));
        await tx.update(trips)
          .set({ seatsBooked, status: statusFor(seatsBooked), updatedAt: now })
          .where(eq(trips.id, load.id));
        await log("Marshal released an unpaid seat", { booking: booking.publicId, seats: booking.seats });
        return { id: load.publicId };
      }
      case "depart": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const riders = await tx.select().from(bookings)
          .where(and(eq(bookings.tripId, load.id), ne(bookings.status, "Cancelled")))
          .for("update");
        let released = 0;
        const notLate: typeof riders = [];
        for (const booking of riders) {
          if (booking.checkedInAt || booking.status === "Missed" || booking.status === "Completed") continue;
          if (now.getTime() < bookingDueAt(booking, load).getTime()) {
            // The taxi is going before this passenger had to be here: they keep their seat, on the next one.
            notLate.push(booking);
            released += booking.seats;
          } else if (booking.paymentStatus === "Paid") {
            // Paid but not at the rank in time: kept on record so an admin can rebook or refund.
            await tx.update(bookings).set({ status: "Missed", closedReason: "No-show", updatedAt: now })
              .where(eq(bookings.id, booking.id));
          } else {
            await tx.update(bookings).set({ status: "Cancelled", closedReason: "No-show", updatedAt: now })
              .where(eq(bookings.id, booking.id));
            released += booking.seats;
          }
        }

        if (notLate.length) {
          const slotAt = load.slotAt ?? load.departureAt;
          const others = await tx.select().from(trips)
            .where(
              and(
                eq(trips.routeId, route.id),
                eq(trips.slotAt, slotAt),
                ne(trips.id, load.id),
                inArray(trips.status, OPEN_LOAD_STATUSES),
                isNull(trips.departedAt)
              )
            )
            .orderBy(asc(trips.loadNumber))
            .for("update");
          const room = others.map((next) => ({ next, seatsBooked: next.seatsBooked }));

          for (const booking of notLate) {
            // A group stays together: it goes to a taxi that can take all of it.
            let target = room.find((entry) => entry.next.seatCapacity - entry.seatsBooked >= booking.seats);
            if (!target) {
              // The rank let this taxi go early, so it owes these passengers the next one, even
              // beyond the day's published number.
              const day = dayRange(sastDate(slotAt));
              const [last] = await tx.select({ number: sql<number>`coalesce(max(${trips.loadNumber}), 0)` }).from(trips)
                .where(and(eq(trips.routeId, route.id), gte(trips.slotAt, day.start), lt(trips.slotAt, day.end)));
              const [next] = await tx.insert(trips)
                .values({
                  publicId: `TX-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
                  fromCity: route.fromCity,
                  toCity: route.toCity,
                  driverName: staff.associationName,
                  departureAt: new Date(Math.max(slotAt.getTime(), now.getTime() + round5(route.fillMinutes / 2) * 60_000)),
                  slotAt,
                  seatCapacity: route.seatCapacity,
                  seatsBooked: 0,
                  fareCents: load.fareCents,
                  status: "Scheduled",
                  routeId: route.id,
                  loadNumber: Number(last?.number ?? 0) + 1,
                })
                .returning();
              target = { next, seatsBooked: 0 };
              room.push(target);
            }
            target.seatsBooked += booking.seats;

            const leaves = target.next.departureAt.getTime();
            const unpaidCash = booking.paymentStatus !== "Paid" && booking.paymentMethod === "Cash";
            await tx.update(bookings)
              .set({
                tripId: target.next.id,
                movedAt: now,
                promisedAt: new Date(Math.max(booking.promisedAt?.getTime() ?? leaves, leaves)),
                holdExpiresAt:
                  unpaidCash && booking.holdExpiresAt
                    ? new Date(Math.max(booking.holdExpiresAt.getTime(), leaves - CASH_CHECK_IN_MINUTES * 60_000))
                    : booking.holdExpiresAt,
                updatedAt: now,
              })
              .where(eq(bookings.id, booking.id));
            await log("Passenger moved to the next taxi", {
              booking: booking.publicId,
              seats: booking.seats,
              to: target.next.publicId,
            });
          }

          for (const entry of room) {
            if (entry.seatsBooked === entry.next.seatsBooked) continue;
            await tx.update(trips)
              .set({
                seatsBooked: entry.seatsBooked,
                status: entry.seatsBooked >= entry.next.seatCapacity ? "Full" : entry.next.status,
                updatedAt: now,
              })
              .where(eq(trips.id, entry.next.id));
          }
        }

        await tx.update(trips)
          .set({
            status: "In progress",
            departedAt: now,
            departureAt: now,
            seatsBooked: Math.max(0, load.seatsBooked - released),
            updatedAt: now,
          })
          .where(eq(trips.id, load.id));
        await log("Taxi departed", {
          seats: load.seatsBooked - released,
          released: released - notLate.reduce((sum, booking) => sum + booking.seats, 0),
          moved: notLate.length,
        });
        return { id: load.publicId, moved: notLate.length };
      }
      case "cancel": {
        if (!waiting) throw new Error("LOAD_CLOSED");
        const [rider] = await tx.select({ id: bookings.id }).from(bookings)
          .where(and(eq(bookings.tripId, load.id), ne(bookings.status, "Cancelled")))
          .limit(1);
        if (rider || load.walkUpSeats > 0) throw new Error("LOAD_HAS_PASSENGERS");
        await tx.update(trips).set({ status: "Cancelled", updatedAt: now }).where(eq(trips.id, load.id));
        await log("Empty taxi removed");
        return { id: load.publicId };
      }
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Admin: associations, ranks, routes and marshals
// ---------------------------------------------------------------------------------------------

/** Everything an admin sets up for ranks, grouped by association. */
export async function getRankDirectory() {
  const db = getDb();
  const [associationRows, rankRows, routeRows, staffRows] = await Promise.all([
    db.select().from(associations).orderBy(asc(associations.name)),
    db.select().from(ranks).orderBy(asc(ranks.name)),
    db.select().from(taxiRoutes).orderBy(asc(taxiRoutes.fromCity), asc(taxiRoutes.toCity)),
    db.select().from(rankStaff).orderBy(asc(rankStaff.name)),
  ]);

  const serviceDays = routeRows.length
    ? await db.select().from(routeServiceDays)
        .where(gte(routeServiceDays.serviceDate, sastDate(new Date())))
        .orderBy(asc(routeServiceDays.serviceDate))
    : [];
  const today = dayRange(sastDate(new Date()));
  const todayLoads = routeRows.length
    ? await db
        .select({
          routeId: trips.routeId,
          loads: sql<string>`count(*)`,
          seats: sql<string>`coalesce(sum(${trips.seatsBooked}), 0)`,
        })
        .from(trips)
        .where(and(isNotNull(trips.routeId), gte(trips.slotAt, today.start), lt(trips.slotAt, today.end), ne(trips.status, "Cancelled")))
        .groupBy(trips.routeId)
    : [];
  const activity = new Map(todayLoads.map((row) => [row.routeId, { loads: Number(row.loads), seats: Number(row.seats) }]));
  const rankName = new Map(rankRows.map((rank) => [rank.id, rank.name]));

  return associationRows.map((association) => ({
    id: association.id,
    name: association.name,
    region: association.region,
    contactName: association.contactName,
    contactPhone: association.contactPhone,
    status: association.status,
    ranks: rankRows
      .filter((rank) => rank.associationId === association.id)
      .map((rank) => ({
        id: rank.id,
        name: rank.name,
        city: rank.city,
        address: rank.address,
        latitude: rank.latitude,
        longitude: rank.longitude,
        status: rank.status,
      })),
    routes: routeRows
      .filter((route) => route.associationId === association.id)
      .map((route) => ({
        id: route.id,
        publicId: route.publicId,
        rankId: route.rankId,
        rank: rankName.get(route.rankId) ?? "",
        from: route.fromCity,
        to: route.toCity,
        dropOff: route.dropOff,
        fareCents: route.fareCents,
        fare: money(route.fareCents),
        bookingFeeCents: route.bookingFeeCents,
        bookingFee: money(route.bookingFeeCents),
        seatCapacity: route.seatCapacity,
        firstDeparture: route.firstDeparture,
        lastDeparture: route.lastDeparture,
        fillMinutes: route.fillMinutes,
        durationMinutes: route.durationMinutes,
        dailyTaxis: route.dailyTaxis,
        stops: route.stops.map((stop) => ({ ...stopShape(stop, route.fareCents), ownFare: stop.fareCents !== null })),
        /** Coming dates that differ from the normal day. */
        serviceDays: serviceDays
          .filter((day) => day.routeId === route.id)
          .map((day) => ({ id: day.id, date: day.serviceDate, taxis: day.taxis, closed: day.closed, note: day.note })),
        status: route.status,
        loadsToday: activity.get(route.id)?.loads ?? 0,
        seatsToday: activity.get(route.id)?.seats ?? 0,
      })),
    staff: staffRows
      .filter((member) => member.associationId === association.id)
      .map((member) => ({
        id: member.id,
        name: member.name,
        email: member.email,
        phone: member.phone,
        role: member.role,
        rankId: member.rankId,
        rank: member.rankId ? (rankName.get(member.rankId) ?? "") : "All ranks",
        status: member.status,
      })),
  }));
}

async function logAdmin(title: string, detail: string, metadata: Record<string, unknown>) {
  await getDb().insert(activityLogs).values({ eventType: "rank_setup", title, detail, metadata });
}

export async function createAssociation(input: { name: string; region: string; contactName: string; contactPhone: string }) {
  const db = getDb();
  const [existing] = await db.select({ id: associations.id }).from(associations)
    .where(ilike(associations.name, input.name.trim())).limit(1);
  if (existing) throw new Error("ASSOCIATION_EXISTS");
  const [association] = await db.insert(associations)
    .values({
      name: input.name.trim(),
      region: input.region.trim(),
      contactName: input.contactName.trim(),
      contactPhone: input.contactPhone.trim(),
    })
    .returning();
  await logAdmin("Association added", association.name, { associationId: association.id });
  return association;
}

export async function updateAssociation(
  id: string,
  patch: Partial<{ name: string; region: string; contactName: string; contactPhone: string; status: "Active" | "Paused" }>
) {
  const [association] = await getDb().update(associations)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(associations.id, id))
    .returning();
  if (!association) throw new Error("NOT_FOUND");
  await logAdmin("Association updated", association.name, { associationId: association.id, ...patch });
  return association;
}

export async function createRank(input: {
  associationId: string;
  name: string;
  city: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}) {
  const db = getDb();
  const [association] = await db.select({ id: associations.id }).from(associations)
    .where(eq(associations.id, input.associationId)).limit(1);
  if (!association) throw new Error("NOT_FOUND");
  const [rank] = await db.insert(ranks)
    .values({
      associationId: input.associationId,
      name: input.name.trim(),
      city: input.city.trim(),
      address: input.address.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
    })
    .returning();
  await logAdmin("Rank added", `${rank.name} · ${rank.city}`, { rankId: rank.id, associationId: rank.associationId });
  return rank;
}

export type RouteInput = {
  rankId: string;
  toCity: string;
  dropOff: string;
  fareCents: number;
  bookingFeeCents: number;
  seatCapacity: number;
  firstDeparture: string;
  lastDeparture: string;
  fillMinutes: number;
  durationMinutes: number;
  dailyTaxis: number;
  stops: RouteStop[];
};

export async function createTaxiRoute(input: RouteInput) {
  const db = getDb();
  const [rank] = await db.select().from(ranks).where(eq(ranks.id, input.rankId)).limit(1);
  if (!rank) throw new Error("NOT_FOUND");
  if (rank.city.trim().toLowerCase() === input.toCity.trim().toLowerCase()) throw new Error("SAME_CITY");
  const [existing] = await db.select({ id: taxiRoutes.id }).from(taxiRoutes)
    .where(and(eq(taxiRoutes.rankId, rank.id), ilike(taxiRoutes.toCity, input.toCity.trim()), ne(taxiRoutes.status, "Removed")))
    .limit(1);
  if (existing) throw new Error("ROUTE_EXISTS");

  const [route] = await db.insert(taxiRoutes)
    .values({
      publicId: `RT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      associationId: rank.associationId,
      rankId: rank.id,
      // Rides are found by town name, so the route leaves from the town its rank is in.
      fromCity: rank.city,
      toCity: input.toCity.trim(),
      dropOff: input.dropOff.trim(),
      fareCents: input.fareCents,
      bookingFeeCents: input.bookingFeeCents,
      seatCapacity: input.seatCapacity,
      firstDeparture: input.firstDeparture,
      lastDeparture: input.lastDeparture,
      fillMinutes: input.fillMinutes,
      durationMinutes: input.durationMinutes,
      dailyTaxis: input.dailyTaxis,
      stops: input.stops,
    })
    .returning();
  await logAdmin("Taxi route added", `${route.fromCity} → ${route.toCity} · ${money(route.fareCents)}`, {
    routeId: route.id,
    route: route.publicId,
    associationId: route.associationId,
  });
  return route;
}

export async function updateTaxiRoute(
  id: string,
  patch: Partial<Omit<RouteInput, "rankId" | "toCity"> & { status: "Active" | "Paused" | "Removed" }>
) {
  const [route] = await getDb().update(taxiRoutes)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(taxiRoutes.id, id))
    .returning();
  if (!route) throw new Error("NOT_FOUND");
  await logAdmin("Taxi route updated", `${route.fromCity} → ${route.toCity}`, { routeId: route.id, ...patch });
  return route;
}

/** Sets one date on a route apart from the normal day: a different number of taxis, or closed. */
export async function saveRouteServiceDay(input: {
  routeId: string;
  date: string;
  taxis: number | null;
  closed: boolean;
  note: string;
}) {
  const db = getDb();
  const [route] = await db.select().from(taxiRoutes).where(eq(taxiRoutes.id, input.routeId)).limit(1);
  if (!route) throw new Error("NOT_FOUND");
  const values = { taxis: input.closed ? null : input.taxis, closed: input.closed, note: input.note.trim() };
  const [day] = await db.insert(routeServiceDays)
    .values({ routeId: route.id, serviceDate: input.date, ...values })
    .onConflictDoUpdate({
      target: [routeServiceDays.routeId, routeServiceDays.serviceDate],
      set: { ...values, updatedAt: new Date() },
    })
    .returning();
  await logAdmin(
    input.closed ? "Route closed for a date" : "Taxis set for a date",
    `${route.fromCity} → ${route.toCity} · ${input.date}${input.closed ? "" : ` · ${input.taxis} taxis`}`,
    { routeId: route.id, route: route.publicId, date: input.date, ...values }
  );
  return day;
}

/** Puts a date back to the route's normal day. */
export async function deleteRouteServiceDay(id: string) {
  const [day] = await getDb().delete(routeServiceDays).where(eq(routeServiceDays.id, id)).returning();
  if (!day) throw new Error("NOT_FOUND");
  await logAdmin("Date put back to the normal day", day.serviceDate, { routeId: day.routeId, date: day.serviceDate });
  return day;
}

export async function createRankStaff(input: {
  associationId: string;
  rankId: string | null;
  name: string;
  email: string;
  phone: string;
  role: "Marshal" | "Manager";
}) {
  const db = getDb();
  const email = input.email.trim().toLowerCase();
  const [association] = await db.select({ id: associations.id }).from(associations)
    .where(eq(associations.id, input.associationId)).limit(1);
  if (!association) throw new Error("NOT_FOUND");
  if (input.rankId) {
    const [rank] = await db.select({ id: ranks.id }).from(ranks)
      .where(and(eq(ranks.id, input.rankId), eq(ranks.associationId, input.associationId))).limit(1);
    if (!rank) throw new Error("NOT_FOUND");
  }
  const [existing] = await db.select({ id: rankStaff.id }).from(rankStaff).where(eq(rankStaff.email, email)).limit(1);
  if (existing) throw new Error("STAFF_EXISTS");

  const [member] = await db.insert(rankStaff)
    .values({
      associationId: input.associationId,
      rankId: input.rankId,
      name: input.name.trim(),
      email,
      phone: input.phone.trim(),
      role: input.role,
    })
    .returning();
  await logAdmin("Rank marshal added", `${member.name} · ${member.email}`, { staffId: member.id, associationId: member.associationId });
  return member;
}

export async function updateRankStaff(id: string, patch: Partial<{ status: "Active" | "Removed"; role: "Marshal" | "Manager" }>) {
  const [member] = await getDb().update(rankStaff)
    .set({ ...patch, updatedAt: new Date() })
    .where(eq(rankStaff.id, id))
    .returning();
  if (!member) throw new Error("NOT_FOUND");
  await logAdmin("Rank marshal updated", `${member.name} · ${member.email}`, { staffId: member.id, ...patch });
  return member;
}
