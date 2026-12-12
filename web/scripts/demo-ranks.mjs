// Demo taxi associations, ranks and routes for testing the rank booking flow, and the functions
// that put them in a database or take them out again. `run(text, params)` runs one SQL statement
// and returns its rows, so the same code serves the command line (Neon) and the tests (in memory).
//
// Everything created belongs to associations whose contact name is "Demo data" and whose name
// ends in "(demo)", so it can be told apart from real associations and removed in one go.
const MARK = "Demo data";
const rand = (value) => Math.round(value * 100);
/** A town on the way and the fare to it, in rand. */
const stop = (name, fare) => ({ name, fareCents: rand(fare) });

export const DEMO_ASSOCIATIONS = [
  {
    name: "Tshwane Long Distance Taxi Association (demo)",
    region: "Gauteng",
    ranks: [
      {
        name: "Bosman Taxi Rank",
        city: "Pretoria",
        address: "Bosman Street and Scheiding Street, Pretoria Central",
        latitude: -25.7586,
        longitude: 28.1852,
        routes: [
          {
            id: "RT-DEMO0001",
            to: "Phalaborwa",
            dropOff: "Phalaborwa Taxi Rank, Nelson Mandela Avenue",
            fare: 480,
            stops: [stop("Polokwane", 300), stop("Tzaneen", 400), stop("The Oaks", 440)],
            first: "05:00",
            last: "15:00",
            fill: 60,
            duration: 390,
            taxis: 6,
          },
          {
            id: "RT-DEMO0002",
            to: "Polokwane",
            dropOff: "Polokwane Taxi Rank, Church Street",
            fare: 300,
            stops: [stop("Bela-Bela", 150), stop("Mokopane", 240)],
            first: "05:00",
            last: "18:00",
            fill: 45,
            duration: 195,
            taxis: 10,
          },
          {
            id: "RT-DEMO0003",
            to: "Mbombela",
            dropOff: "Mbombela Taxi Rank, Brown Street",
            fare: 320,
            stops: [stop("eMalahleni", 140), stop("Middelburg", 170)],
            first: "06:00",
            last: "16:00",
            fill: 60,
            duration: 225,
            taxis: 5,
          },
        ],
      },
    ],
  },
  {
    name: "Wanderers Long Distance Taxi Association (demo)",
    region: "Gauteng",
    ranks: [
      {
        name: "Wanderers Taxi Rank",
        city: "Johannesburg",
        address: "Wanderers Street and Noord Street, Johannesburg CBD",
        latitude: -26.1968,
        longitude: 28.0466,
        routes: [
          {
            id: "RT-DEMO0004",
            to: "Durban",
            dropOff: "Durban Station Taxi Rank, Umgeni Road",
            fare: 430,
            stops: [stop("Harrismith", 260), stop("Pietermaritzburg", 390)],
            first: "05:00",
            last: "17:00",
            fill: 60,
            duration: 420,
            taxis: 8,
          },
          {
            id: "RT-DEMO0005",
            to: "Polokwane",
            dropOff: "Polokwane Taxi Rank, Church Street",
            fare: 330,
            stops: [stop("Bela-Bela", 180), stop("Mokopane", 270)],
            first: "05:00",
            last: "18:00",
            fill: 45,
            duration: 240,
            taxis: 8,
          },
          {
            id: "RT-DEMO0006",
            to: "Bloemfontein",
            dropOff: "Bloemfontein Central Taxi Rank",
            fare: 380,
            stops: [stop("Kroonstad", 230)],
            first: "06:00",
            last: "15:00",
            fill: 75,
            duration: 285,
            taxis: 4,
          },
        ],
      },
    ],
  },
  {
    name: "Polokwane Long Distance Taxi Association (demo)",
    region: "Limpopo",
    ranks: [
      {
        name: "Polokwane Church Street Taxi Rank",
        city: "Polokwane",
        address: "Church Street and Devenish Street, Polokwane",
        latitude: -23.9108,
        longitude: 29.4527,
        routes: [
          {
            id: "RT-DEMO0007",
            to: "Pretoria",
            dropOff: "Bosman Taxi Rank, Pretoria Central",
            fare: 300,
            stops: [stop("Mokopane", 90), stop("Bela-Bela", 190)],
            first: "05:00",
            last: "17:00",
            fill: 45,
            duration: 195,
            taxis: 10,
          },
          {
            id: "RT-DEMO0008",
            to: "Phalaborwa",
            dropOff: "Phalaborwa Taxi Rank, Nelson Mandela Avenue",
            fare: 220,
            stops: [stop("Tzaneen", 120), stop("The Oaks", 170)],
            first: "06:00",
            last: "17:00",
            fill: 60,
            duration: 180,
            taxis: 6,
          },
          {
            id: "RT-DEMO0009",
            to: "Thohoyandou",
            dropOff: "Thohoyandou Taxi Rank",
            fare: 190,
            stops: [],
            first: "06:00",
            last: "17:00",
            fill: 60,
            duration: 150,
            taxis: 5,
          },
        ],
      },
    ],
  },
  {
    name: "Ba-Phalaborwa Taxi Association (demo)",
    region: "Limpopo",
    ranks: [
      {
        name: "Phalaborwa Taxi Rank",
        city: "Phalaborwa",
        address: "Nelson Mandela Avenue, Phalaborwa",
        latitude: -23.9428,
        longitude: 31.1411,
        routes: [
          {
            id: "RT-DEMO0010",
            to: "Pretoria",
            dropOff: "Bosman Taxi Rank, Pretoria Central",
            fare: 480,
            stops: [stop("The Oaks", 80), stop("Tzaneen", 130), stop("Polokwane", 220)],
            first: "04:30",
            last: "13:00",
            fill: 75,
            duration: 390,
            taxis: 5,
          },
        ],
      },
    ],
  },
  {
    name: "eThekwini Long Distance Taxi Association (demo)",
    region: "KwaZulu-Natal",
    ranks: [
      {
        name: "Durban Station Taxi Rank",
        city: "Durban",
        address: "Umgeni Road, Durban Central",
        latitude: -29.8456,
        longitude: 31.0216,
        routes: [
          {
            id: "RT-DEMO0011",
            to: "Johannesburg",
            dropOff: "Wanderers Taxi Rank, Johannesburg CBD",
            fare: 430,
            stops: [stop("Pietermaritzburg", 90), stop("Harrismith", 230)],
            first: "05:00",
            last: "16:00",
            fill: 60,
            duration: 420,
            taxis: 8,
          },
        ],
      },
    ],
  },
];

async function demoAssociationIds(run) {
  const rows = await run("select id from associations where contact_name = $1 and name like '%(demo)'", [MARK]);
  return rows.map((row) => row.id);
}

/** Deletes the demo data. Refuses when someone paid for a seat on a demo taxi, unless `force`. */
export async function removeDemoRanks(run, { force = false, log = console.log } = {}) {
  const ids = await demoAssociationIds(run);
  if (!ids.length) {
    log("No demo taxi data to remove.");
    return { associations: 0, loads: 0 };
  }
  const onDemoTrips = `from bookings b join trips t on t.id = b.trip_id join taxi_routes r on r.id = t.route_id
    where r.association_id = any($1::uuid[])`;
  const [{ count: paid }] = await run(`select count(*)::int as count ${onDemoTrips} and b.payment_status = 'Paid'`, [ids]);
  if (paid > 0 && !force) {
    throw new Error(
      `${paid} paid booking(s) exist on demo taxis. Refund or check them first, or run again with --force to delete them too.`,
    );
  }
  await run(`delete from payments where booking_id in (select b.id ${onDemoTrips})`, [ids]);
  const loads = await run(
    "delete from trips where route_id in (select id from taxi_routes where association_id = any($1::uuid[])) returning id",
    [ids],
  );
  // Ranks, routes, service days and marshals go with their association.
  const gone = await run("delete from associations where id = any($1::uuid[]) returning id", [ids]);
  log(`Removed ${gone.length} demo association(s) and ${loads.length} taxi load(s) with their bookings.`);
  return { associations: gone.length, loads: loads.length };
}

/**
 * Adds or refreshes the demo data; running it twice changes nothing the second time.
 * `marshal` makes that app account a marshal at the demo rank whose name contains `rank`;
 * `sales` turns taxi seat sales on.
 */
export async function seedDemoRanks(run, { marshal, rank = "bosman", sales = false, log = console.log } = {}) {
  const [column] = await run(
    "select 1 as ok from information_schema.columns where table_name = 'taxi_routes' and column_name = 'stops'",
  );
  if (!column) throw new Error("This database is missing the route stops column. Run `npm run db:migrate` first.");

  let rankCount = 0;
  let routeCount = 0;
  const rankIds = new Map();
  for (const association of DEMO_ASSOCIATIONS) {
    const [{ id: associationId }] = await run(
      `insert into associations (name, region, contact_name, contact_phone, status)
       values ($1, $2, $3, '', 'Active')
       on conflict (name) do update set region = excluded.region, contact_name = excluded.contact_name,
         status = 'Active', updated_at = now()
       returning id`,
      [association.name, association.region, MARK],
    );
    for (const place of association.ranks) {
      const [existing] = await run("select id from ranks where association_id = $1 and name = $2 limit 1", [
        associationId,
        place.name,
      ]);
      const values = [place.city, place.address, place.latitude, place.longitude];
      const [{ id: rankId }] = existing
        ? await run(
            `update ranks set city = $2, address = $3, latitude = $4, longitude = $5, status = 'Active', updated_at = now()
             where id = $1 returning id`,
            [existing.id, ...values],
          )
        : await run(
            `insert into ranks (association_id, name, city, address, latitude, longitude, status)
             values ($1, $2, $3, $4, $5, $6, 'Active') returning id`,
            [associationId, place.name, ...values],
          );
      rankIds.set(place.name, { rankId, associationId });
      rankCount += 1;
      for (const route of place.routes) {
        await run(
          `insert into taxi_routes (public_id, association_id, rank_id, from_city, to_city, drop_off, fare_cents,
             booking_fee_cents, seat_capacity, first_departure, last_departure, fill_minutes, duration_minutes,
             daily_taxis, stops, status)
           values ($1, $2, $3, $4, $5, $6, $7, 1000, 15, $8, $9, $10, $11, $12, $13::jsonb, 'Active')
           on conflict (public_id) do update set association_id = excluded.association_id, rank_id = excluded.rank_id,
             from_city = excluded.from_city, to_city = excluded.to_city, drop_off = excluded.drop_off,
             fare_cents = excluded.fare_cents, first_departure = excluded.first_departure,
             last_departure = excluded.last_departure, fill_minutes = excluded.fill_minutes,
             duration_minutes = excluded.duration_minutes, daily_taxis = excluded.daily_taxis,
             stops = excluded.stops, status = 'Active', updated_at = now()`,
          [
            route.id,
            associationId,
            rankId,
            place.city,
            route.to,
            route.dropOff,
            rand(route.fare),
            route.first,
            route.last,
            route.fill,
            route.duration,
            route.taxis,
            JSON.stringify(route.stops),
          ],
        );
        routeCount += 1;
      }
    }
  }
  log(`Demo taxi data is in place: ${DEMO_ASSOCIATIONS.length} associations, ${rankCount} ranks, ${routeCount} routes.`);

  const email = marshal?.trim().toLowerCase();
  if (email) {
    const wanted = rank.trim().toLowerCase();
    const name = [...rankIds.keys()].find((item) => item.toLowerCase().includes(wanted));
    if (!name) throw new Error(`No demo rank has "${wanted}" in its name.`);
    const { rankId, associationId } = rankIds.get(name);
    await run(
      `insert into rank_staff (association_id, rank_id, name, email, role, status)
       values ($1, $2, 'Demo marshal', $3, 'Marshal', 'Active')
       on conflict (email) do update set association_id = excluded.association_id, rank_id = excluded.rank_id,
         status = 'Active', updated_at = now()`,
      [associationId, rankId, email],
    );
    log(`The account you named is now a marshal at ${name}.`);
  }

  if (sales) {
    await run(
      `insert into app_settings (key, value) values ('rank_sales', 'on')
       on conflict (key) do update set value = 'on', updated_at = now()`,
    );
    log("Taxi seat sales are on.");
  } else {
    const [setting] = await run("select value from app_settings where key = 'rank_sales'");
    if (setting?.value !== "on")
      log("Taxi seat sales are off, so the ranks are listed but nothing can be booked. Run again with --sales, or turn sales on in admin.");
  }
  return { associations: DEMO_ASSOCIATIONS.length, ranks: rankCount, routes: routeCount };
}

