// The rules that keep taxi rank bookings honest, run against the web app's real data layer on an
// in-memory Postgres built from the committed migrations.
//
//   node --experimental-strip-types --test scripts/rank-rules.test.mts
//
// One connection only: this proves the rules, not what happens when two requests race for a seat.
import "./rank/hooks.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { WEB } from "./rank/hooks.mjs";

const { migrate, client } = await import("./rank/test-db.mts");
const web = (file: string) => import(pathToFileURL(path.join(WEB, file)).href);

const migrations = await migrate();
const R = await web("lib/db/ranks.ts");
const P = await web("lib/db/public.ts");

const MARSHAL = "marshal@example.test";
const MINUTE = 60_000;
const tomorrow = new Date(Date.now() + 2 * 3600e3 + 24 * 3600e3).toISOString().slice(0, 10);
const slotTime = (hhmm: string) => new Date(`${tomorrow}T${hhmm.slice(0, 2)}:${hhmm.slice(2)}:00+02:00`);

const association = await R.createAssociation({
  name: "Wanderers Long Distance Taxi Association",
  region: "Gauteng",
  contactName: "Mr Dlamini",
  contactPhone: "011 555 0100",
});
const rank = await R.createRank({
  associationId: association.id,
  name: "Wanderers Taxi Rank",
  city: "Johannesburg",
  address: "Wanderers St & Noord St",
  latitude: -26.1975,
  longitude: 28.0457,
});
await R.createRankStaff({ associationId: association.id, rankId: rank.id, name: "Sipho Dlamini", email: MARSHAL, phone: "", role: "Marshal" });

type Route = { id: string; publicId: string; toCity: string };
let routes = 0;
/** Each test works on its own route, so one test's taxis never count against another's. */
function makeRoute(overrides: Record<string, unknown> = {}): Promise<Route> {
  routes += 1;
  return R.createTaxiRoute({
    rankId: rank.id,
    toCity: `Town ${routes}`,
    dropOff: "",
    fareCents: 45000,
    bookingFeeCents: 1000,
    seatCapacity: 4,
    firstDeparture: "05:00",
    lastDeparture: "17:00",
    fillMinutes: 60,
    durationMinutes: 240,
    dailyTaxis: 3,
    ...overrides,
  });
}

let riders = 0;
function rider() {
  riders += 1;
  return { name: `Rider ${riders}`, email: `rider${riders}@example.test`, city: "Johannesburg" };
}

const slotId = (route: Route, hhmm: string) => `${route.publicId}.${tomorrow.replaceAll("-", "")}.${hhmm}`;

function book(route: Route, hhmm: string, options: { seats?: number; method?: "Cash" | "Online"; passenger?: ReturnType<typeof rider> } = {}) {
  return R.createRankBooking({
    tripId: slotId(route, hhmm),
    seats: options.seats ?? 1,
    paymentMethod: options.method ?? "Cash",
    passenger: options.passenger ?? rider(),
  });
}

const search = (route: Route) => R.searchRankDepartures({ to: route.toCity, date: tomorrow });
const one = async (sqlText: string, values: unknown[] = []) => (await client.query<any>(sqlText, values)).rows[0];
const bookingRow = (id: string) => one("select * from bookings where public_id = $1", [id]);
const loadRow = (id: string) => one("select * from trips where public_id = $1", [id]);
const logged = async (title: string) => (await client.query<any>("select * from activity_logs where title = $1 order by created_at", [title])).rows;
const marshal = (loadId: string, action: Record<string, unknown>) => R.applyMarshalAction(MARSHAL, loadId, action);
/** Moves a booking's deadlines, in minutes from now, as if time had passed. */
const setTimes = (id: string, times: { hold?: number; promised?: number }) =>
  client.query(
    `update bookings set
       hold_expires_at = case when $2::int is null then hold_expires_at else now() + $2::int * interval '1 minute' end,
       promised_at = case when $3::int is null then promised_at else now() + $3::int * interval '1 minute' end
     where public_id = $1`,
    [id, times.hold ?? null, times.promised ?? null]
  );
const markPaid = (id: string) =>
  client.query("update bookings set payment_status = 'Paid', status = 'Confirmed' where public_id = $1", [id]);
const near = (actual: Date | string, expected: number, label: string) =>
  assert.ok(Math.abs(new Date(actual).getTime() - expected) < 2 * MINUTE, `${label}: ${new Date(actual).toISOString()}`);

test("every migration applies to an empty database", () => {
  assert.equal(migrations.at(-1), "0006_rank_supply_and_holds");
});

test("nothing can be booked until an admin turns taxi seat sales on", async () => {
  const route = await makeRoute();
  assert.equal(await R.rankSalesOpen(), false);
  assert.equal((await search(route)).length, 0);
  await assert.rejects(book(route, "0700"), /RANK_SALES_PAUSED/);

  await R.setRankSales(true);
  assert.equal((await search(route)).length, 13, "one time an hour from 05:00 to 17:00");
  assert.equal((await search(route))[0].driver.verified, false, "no verification is claimed for a rank taxi");
});

test("a route with no taxis published sells nothing", async () => {
  const route = await makeRoute({ dailyTaxis: 0 });
  assert.equal((await search(route)).length, 0);
  await assert.rejects(book(route, "0700"), /SOLD_OUT/);
});

test("bookings never open more taxis in a day than the rank has published", async () => {
  const route = await makeRoute({ dailyTaxis: 2, seatCapacity: 2 });
  const first = await book(route, "0600");
  await book(route, "0700");

  const offered = await search(route);
  assert.equal(offered.length, 2, "only the two taxis in use are offered; untouched times are gone");
  await assert.rejects(book(route, "0800"), /SOLD_OUT/);

  const second = await book(route, "0600");
  assert.equal(second.trip.id, first.trip.id, "a taxi already in use still takes passengers");
  assert.equal((await loadRow(first.trip.id)).status, "Full");
  await assert.rejects(book(route, "0600"), /SOLD_OUT/, "a full time does not open another taxi past the limit");
});

test("one date can have its own number of taxis, or be closed", async () => {
  const route = await makeRoute({ dailyTaxis: 1 });
  await book(route, "0600");
  await assert.rejects(book(route, "0700"), /SOLD_OUT/);

  const day = await R.saveRouteServiceDay({ routeId: route.id, date: tomorrow, taxis: 2, closed: false, note: "Extra taxi" });
  await book(route, "0700");

  await R.saveRouteServiceDay({ routeId: route.id, date: tomorrow, taxis: null, closed: true, note: "Strike" });
  assert.equal((await search(route)).length, 0);
  await assert.rejects(book(route, "0600"), /DATE_CLOSED/, "a closed date takes no bookings, even on a taxi already open");

  await R.deleteRouteServiceDay(day.id);
  assert.equal((await search(route)).length, 2, "back on the normal day: the two taxis in use, nothing new");
});

test("a seat is held until a deadline the passenger is given", async () => {
  const route = await makeRoute();
  const online = await book(route, "0700", { method: "Online" });
  near(online.holdExpiresAt, Date.now() + 15 * MINUTE, "online: 15 minutes to pay");

  const cash = await book(route, "0700");
  const row = await bookingRow(cash.id);
  assert.equal(new Date(row.hold_expires_at).getTime(), slotTime("0700").getTime() - 20 * MINUTE, "cash: 20 minutes before leaving");
  assert.equal(new Date(row.promised_at).getTime(), slotTime("0700").getTime());

  // A taxi that is loading and leaves in 10 minutes can still be reserved for a short while.
  const loading = await R.openMarshalLoad(MARSHAL, route.publicId);
  await client.query("update trips set departure_at = now() + interval '10 minutes' where public_id = $1", [loading.id]);
  const late = await R.createRankBooking({ tripId: loading.id, seats: 1, paymentMethod: "Cash", passenger: rider() });
  near(late.holdExpiresAt, Date.now() + 15 * MINUTE, "cash on a loading taxi: held 15 minutes");
});

test("cash reservations are kept small", async () => {
  const route = await makeRoute({ seatCapacity: 15 });
  await assert.rejects(book(route, "0700", { seats: 5 }), /CASH_SEAT_LIMIT/);

  const passenger = rider();
  await book(route, "0700", { passenger, seats: 4 });
  await book(route, "0800", { passenger });
  await assert.rejects(book(route, "0900", { passenger }), /CASH_LIMIT/);
  await book(route, "0900", { passenger, method: "Online" });
});

test("an unpaid seat is released when its hold runs out, and only then", async () => {
  const route = await makeRoute({ seatCapacity: 6 });
  const cashLate = await book(route, "0700");
  const onlineLate = await book(route, "0700", { method: "Online" });
  const onlineInGrace = await book(route, "0700", { method: "Online" });
  const paid = await book(route, "0700", { method: "Online" });
  const checkedIn = await book(route, "0700");
  const notDue = await book(route, "0700");
  const loadId = cashLate.trip.id;
  assert.equal((await loadRow(loadId)).status, "Full");

  await markPaid(paid.id);
  await marshal(loadId, { type: "check-in", bookingId: checkedIn.id });
  await setTimes(cashLate.id, { hold: -1 });
  await setTimes(onlineLate.id, { hold: -6 });
  await setTimes(onlineInGrace.id, { hold: -2 });
  await setTimes(paid.id, { hold: -30 });
  await setTimes(checkedIn.id, { hold: -30 });

  assert.equal(await R.expireDueHolds(), 2);
  for (const id of [cashLate.id, onlineLate.id]) {
    const row = await bookingRow(id);
    assert.deepEqual([row.status, row.closed_reason], ["Cancelled", "Expired"]);
  }
  assert.equal((await bookingRow(onlineInGrace.id)).status, "Awaiting payment", "a checkout in progress gets 5 more minutes");
  assert.equal((await bookingRow(paid.id)).status, "Confirmed");
  assert.equal((await bookingRow(checkedIn.id)).status, "Confirmed");
  assert.equal((await bookingRow(notDue.id)).status, "Reserved");

  const load = await loadRow(loadId);
  assert.deepEqual([load.seats_booked, load.status], [4, "Scheduled"], "the seats are back on sale");
  assert.equal(await R.expireDueHolds(), 0, "running it again releases nothing more");
  assert.ok((await logged("Cash seat released: not checked in on time")).some((log) => log.metadata.booking === cashLate.id));
});

test("money that arrives after a seat was released is flagged, and the seat is not taken back", async () => {
  const route = await makeRoute();
  const booking = await book(route, "0700", { method: "Online" });
  const row = await bookingRow(booking.id);
  await P.createPendingMobilePayment({ bookingDatabaseId: row.id, reference: "PAY-LATE0001", amountCents: booking.amountCents });
  await setTimes(booking.id, { hold: -10 });
  await R.expireDueHolds();

  await P.settleMobilePayment("PAY-LATE0001");
  const after = await bookingRow(booking.id);
  assert.deepEqual([after.status, after.payment_status], ["Cancelled", "Paid"]);
  assert.equal((await loadRow(booking.trip.id)).seats_booked, 0);
  assert.equal((await logged("Paid after the seat was released: rebook or refund")).length, 1);

  // Once the time to pay is up, no new checkout can start, even before the seat is swept.
  const slow = await book(route, "0800", { method: "Online" });
  await setTimes(slow.id, { hold: -1 });
  await assert.rejects(
    P.createPendingMobilePayment({ bookingDatabaseId: (await bookingRow(slow.id)).id, reference: "PAY-LATE0002", amountCents: slow.amountCents }),
    /BOOKING_CLOSED/
  );
});

test("a later leaving time gives passengers longer; an earlier one takes nothing away", async () => {
  const route = await makeRoute();
  const booking = await book(route, "0700");
  await setTimes(booking.id, { hold: 10, promised: 30 });

  await marshal(booking.trip.id, { type: "estimate", minutes: 120 });
  let row = await bookingRow(booking.id);
  near(row.hold_expires_at, Date.now() + 100 * MINUTE, "check-in deadline follows the later time");
  near(row.promised_at, Date.now() + 120 * MINUTE, "promised time follows the later time");

  await marshal(booking.trip.id, { type: "estimate", minutes: 5 });
  row = await bookingRow(booking.id);
  near(row.hold_expires_at, Date.now() + 100 * MINUTE, "deadline is not shortened");
  near(row.promised_at, Date.now() + 120 * MINUTE, "promised time is not shortened");
  assert.equal((await logged("Leaving time updated")).filter((log) => log.metadata.publicId === booking.trip.id).length, 2);
});

test("a taxi that leaves early moves passengers who are not late to the next taxi", async () => {
  const route = await makeRoute({ dailyTaxis: 1 });
  const cashOnTime = await book(route, "0700");
  const paidOnTime = await book(route, "0700", { method: "Online" });
  const cashLate = await book(route, "0700");
  const paidLate = await book(route, "0700", { method: "Online" });
  const loadId = cashOnTime.trip.id;
  await markPaid(paidOnTime.id);
  await markPaid(paidLate.id);
  await setTimes(cashLate.id, { hold: -1 });
  await setTimes(paidLate.id, { promised: -1 });
  const holdBefore = (await bookingRow(cashOnTime.id)).hold_expires_at;

  const preview = await R.getMarshalLoad(MARSHAL, loadId);
  // The sweep on opening the screen has already released the late cash seat.
  assert.deepEqual(preview.leaving, { movingSeats: 2, releasedSeats: 0, missedSeats: 1 });

  await marshal(loadId, { type: "assign", registration: "bx 12 cd gp", driverName: "Bongani" });
  const result = await marshal(loadId, { type: "depart" });
  assert.equal(result.moved, 2);

  const left = await loadRow(loadId);
  assert.deepEqual([left.status, left.seats_booked], ["In progress", 1], "only the missed paid seat stays on record");
  const moved = await bookingRow(cashOnTime.id);
  const next = await one("select * from trips where id = $1", [moved.trip_id]);
  assert.notEqual(next.public_id, loadId);
  assert.deepEqual([next.load_number, next.status, next.seats_booked], [2, "Scheduled", 2], "the rank owes them a taxi, beyond the day's number");
  assert.equal(new Date(next.slot_at).getTime(), slotTime("0700").getTime(), "same time as they booked");
  assert.ok(moved.moved_at);
  assert.equal(moved.status, "Reserved");
  assert.ok(new Date(moved.hold_expires_at).getTime() >= new Date(holdBefore).getTime(), "their deadline is not shortened");
  assert.equal((await bookingRow(paidOnTime.id)).trip_id, moved.trip_id);

  const late = await bookingRow(cashLate.id);
  assert.deepEqual([late.status, late.closed_reason], ["Cancelled", "Expired"]);
  const missed = await bookingRow(paidLate.id);
  assert.deepEqual([missed.status, missed.closed_reason], ["Missed", "No-show"]);

  const nextView = await R.getMarshalLoad(MARSHAL, next.public_id);
  assert.equal(nextView.passengers.filter((passenger: { moved: boolean }) => passenger.moved).length, 2);
});

test("a trip closed by time is not reported as arrived", async () => {
  const route = await makeRoute();
  const timed = await book(route, "0700");
  const confirmed = await book(route, "0800");
  for (const booking of [timed, confirmed]) {
    await marshal(booking.trip.id, { type: "check-in", bookingId: booking.id });
    await marshal(booking.trip.id, { type: "depart" });
  }

  await client.query("update trips set departed_at = now() - interval '10 hours' where public_id = $1", [timed.trip.id]);
  await R.completeArrivedLoads();
  const closed = await loadRow(timed.trip.id);
  assert.deepEqual([closed.status, closed.arrived_at], ["Completed", null]);

  await marshal(confirmed.trip.id, { type: "arrive" });
  assert.ok((await loadRow(confirmed.trip.id)).arrived_at, "only a marshal's confirmation records an arrival");
});

test("a paused route still serves the passengers it has", async () => {
  const route = await makeRoute();
  const passenger = rider();
  const booking = await book(route, "0700", { passenger });
  await R.updateTaxiRoute(route.id, { status: "Paused" });

  assert.equal((await search(route)).length, 0);
  await assert.rejects(book(route, "0700"), /TRIP_UNAVAILABLE/);

  const dashboard = await R.getMarshalDashboard(MARSHAL, tomorrow);
  const view = dashboard.routes.find((entry: { id: string }) => entry.id === route.publicId);
  assert.equal(view.open, false);
  assert.equal(view.loads.length, 1, "the marshal still sees the taxi with its passenger");
  assert.deepEqual(view.supply, { limit: 3, used: 1, closed: false });
  assert.ok(await P.getPassengerBookingForPayment(booking.id, passenger.email), "the ticket still opens");
});

test("cash and boarding actions are written to the activity log", async () => {
  const route = await makeRoute();
  const booking = await book(route, "0700", { seats: 2 });
  const loadId = booking.trip.id;
  await marshal(loadId, { type: "walk-up", seats: 1 });
  await marshal(loadId, { type: "check-in", bookingId: booking.id });
  await marshal(loadId, { type: "undo-check-in", bookingId: booking.id });

  const forLoad = (rows: any[]) => rows.filter((log) => log.metadata.publicId === loadId);
  const [walkUp] = forLoad(await logged("Walk-up passenger added"));
  assert.equal(walkUp.metadata.cashCents, 45000);
  const [checkIn] = forLoad(await logged("Passenger checked in, cash received"));
  assert.equal(checkIn.metadata.cashCents, 90000, "the fare the passenger was quoted, no online fee");
  assert.ok(checkIn.metadata.staffId);
  const payment = await one("select * from payments where public_id = $1", [checkIn.metadata.payment]);
  assert.deepEqual([payment.amount_cents, payment.method, payment.status], [90000, "Cash", "Settled"]);

  assert.equal(forLoad(await logged("Check-in undone")).length, 1);
  const row = await bookingRow(booking.id);
  assert.deepEqual([row.checked_in_at, row.payment_status], [null, "Paid"], "undoing a check-in does not undo the payment");
});
