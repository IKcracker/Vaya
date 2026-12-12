import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * Long-distance taxi associations and the ranks they load at. A route belongs to one association
 * and leaves from one rank at a fare the association sets. Taxis on a route load one at a time and
 * leave when full; each load is a row in `trips` with `routeId` set.
 */
export const associations = pgTable("associations", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull().unique(),
  region: varchar("region", { length: 120 }).notNull().default(""),
  contactName: varchar("contact_name", { length: 160 }).notNull().default(""),
  contactPhone: varchar("contact_phone", { length: 40 }).notNull().default(""),
  status: varchar("status", { length: 40 }).notNull().default("Active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const ranks = pgTable("ranks", {
  id: uuid("id").defaultRandom().primaryKey(),
  associationId: uuid("association_id")
    .references(() => associations.id, { onDelete: "cascade" })
    .notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  city: varchar("city", { length: 120 }).notNull(),
  address: varchar("address", { length: 240 }).notNull().default(""),
  latitude: doublePrecision("latitude"),
  longitude: doublePrecision("longitude"),
  status: varchar("status", { length: 40 }).notNull().default("Active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const taxiRoutes = pgTable("taxi_routes", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicId: varchar("public_id", { length: 32 }).notNull().unique(),
  associationId: uuid("association_id")
    .references(() => associations.id, { onDelete: "cascade" })
    .notNull(),
  rankId: uuid("rank_id")
    .references(() => ranks.id, { onDelete: "cascade" })
    .notNull(),
  fromCity: varchar("from_city", { length: 120 }).notNull(),
  toCity: varchar("to_city", { length: 120 }).notNull(),
  /** Where the taxi drops off, for example "Polokwane Taxi Rank, Church Street". */
  dropOff: varchar("drop_off", { length: 240 }).notNull().default(""),
  fareCents: integer("fare_cents").notNull(),
  /** Charged per seat on top of the fare when the passenger pays online. */
  bookingFeeCents: integer("booking_fee_cents").notNull().default(1000),
  seatCapacity: integer("seat_capacity").notNull().default(15),
  /** Rank hours in South African time, "HH:MM". Loads are estimated between them. */
  firstDeparture: varchar("first_departure", { length: 5 }).notNull().default("05:00"),
  lastDeparture: varchar("last_departure", { length: 5 }).notNull().default("17:00"),
  /** Roughly how long a taxi takes to fill, used to estimate when each load leaves. */
  fillMinutes: integer("fill_minutes").notNull().default(60),
  durationMinutes: integer("duration_minutes").notNull().default(240),
  /**
   * How many taxis the rank has for this route on a normal day. Bookings never open more taxis
   * than this; 0 means none has been published, so nothing can be booked.
   */
  dailyTaxis: integer("daily_taxis").notNull().default(0),
  /**
   * Towns the taxi passes on the way, in order, where passengers can get off. A stop without its
   * own fare costs the full route fare.
   */
  stops: jsonb("stops").$type<{ name: string; fareCents: number | null }[]>().notNull().default([]),
  status: varchar("status", { length: 40 }).notNull().default("Active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One date on a route that differs from the normal day: a different number of taxis, or closed. */
export const routeServiceDays = pgTable(
  "route_service_days",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    routeId: uuid("route_id")
      .references(() => taxiRoutes.id, { onDelete: "cascade" })
      .notNull(),
    /** The day in South African time, "YYYY-MM-DD". */
    serviceDate: varchar("service_date", { length: 10 }).notNull(),
    /** Taxis available that day; null keeps the route's normal number. */
    taxis: integer("taxis"),
    /** No bookings are taken for this date (strike, holiday, road closure). */
    closed: boolean("closed").notNull().default(false),
    note: varchar("note", { length: 200 }).notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique("route_service_days_route_date_unique").on(table.routeId, table.serviceDate)]
);

/** Switches an admin can flip without a deploy, such as pausing taxi seat sales. */
export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 60 }).primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** People who run a rank in the app: queue marshals load taxis, managers also see reports. */
export const rankStaff = pgTable("rank_staff", {
  id: uuid("id").defaultRandom().primaryKey(),
  associationId: uuid("association_id")
    .references(() => associations.id, { onDelete: "cascade" })
    .notNull(),
  /** The rank they work at; null means every rank of the association. */
  rankId: uuid("rank_id").references(() => ranks.id, { onDelete: "set null" }),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 40 }).notNull().default(""),
  role: varchar("role", { length: 40 }).notNull().default("Marshal"),
  status: varchar("status", { length: 40 }).notNull().default("Active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const drivers = pgTable("drivers", {
  id: uuid("id").defaultRandom().primaryKey(),
  initials: varchar("initials", { length: 4 }).notNull(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 255 }).unique(),
  phone: varchar("phone", { length: 40 }),
  location: varchar("location", { length: 180 }).notNull(),
  vehicleMake: varchar("vehicle_make", { length: 100 }).notNull(),
  vehicleModel: varchar("vehicle_model", { length: 100 }).notNull(),
  vehicleYear: integer("vehicle_year").notNull(),
  vehicleRegistration: varchar("vehicle_registration", { length: 30 }),
  vehicleColor: varchar("vehicle_color", { length: 60 }),
  checks: varchar("checks", { length: 180 }).notNull().default("Pending review"),
  status: varchar("status", { length: 40 }).notNull().default("Review"),
  submittedAt: timestamp("submitted_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const driverVehicles = pgTable("driver_vehicles", {
  id: uuid("id").defaultRandom().primaryKey(),
  driverId: uuid("driver_id")
    .references(() => drivers.id, { onDelete: "cascade" })
    .notNull(),
  make: varchar("make", { length: 100 }).notNull(),
  model: varchar("model", { length: 100 }).notNull(),
  year: integer("year").notNull(),
  registration: varchar("registration", { length: 30 }).notNull(),
  color: varchar("color", { length: 60 }).notNull(),
  status: varchar("status", { length: 40 }).notNull().default("Needs info"),
  checks: varchar("checks", { length: 180 }).notNull().default("0/2 required documents uploaded"),
  isPrimary: boolean("is_primary").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const driverDocuments = pgTable("driver_documents", {
  id: uuid("id").defaultRandom().primaryKey(),
  driverId: uuid("driver_id")
    .references(() => drivers.id, { onDelete: "cascade" })
    .notNull(),
  vehicleId: uuid("vehicle_id").references(() => driverVehicles.id, { onDelete: "cascade" }),
  kind: varchar("kind", { length: 60 }).notNull(),
  fileName: varchar("file_name", { length: 255 }).notNull(),
  contentType: varchar("content_type", { length: 120 }).notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  fileData: text("file_data").notNull(),
  status: varchar("status", { length: 40 }).notNull().default("Review"),
  reviewNote: text("review_note"),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const passengers = pgTable("passengers", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: varchar("name", { length: 160 }).notNull(),
  email: varchar("email", { length: 255 }).notNull().unique(),
  phone: varchar("phone", { length: 40 }),
  city: varchar("city", { length: 120 }).notNull(),
  profileImageContentType: varchar("profile_image_content_type", { length: 120 }),
  profileImageData: text("profile_image_data"),
  profileImageUpdatedAt: timestamp("profile_image_updated_at", { withTimezone: true }),
  tripsCount: integer("trips_count").notNull().default(0),
  status: varchar("status", { length: 40 }).notNull().default("Active"),
  joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const trips = pgTable("trips", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicId: varchar("public_id", { length: 32 }).notNull().unique(),
  fromCity: varchar("from_city", { length: 120 }).notNull(),
  toCity: varchar("to_city", { length: 120 }).notNull(),
  driverId: uuid("driver_id").references(() => drivers.id, { onDelete: "set null" }),
  vehicleId: uuid("vehicle_id").references(() => driverVehicles.id, { onDelete: "set null" }),
  driverName: varchar("driver_name", { length: 160 }).notNull(),
  vehicleMake: varchar("vehicle_make", { length: 100 }),
  vehicleModel: varchar("vehicle_model", { length: 100 }),
  vehicleYear: integer("vehicle_year"),
  vehicleRegistration: varchar("vehicle_registration", { length: 30 }),
  vehicleColor: varchar("vehicle_color", { length: 60 }),
  departureAt: timestamp("departure_at", { withTimezone: true }).notNull(),
  seatCapacity: integer("seat_capacity").notNull(),
  seatsBooked: integer("seats_booked").notNull().default(0),
  fareCents: integer("fare_cents").notNull(),
  status: varchar("status", { length: 40 }).notNull().default("Scheduled"),
  /** Set for a taxi load on an association route; null for a private ride. */
  routeId: uuid("route_id").references(() => taxiRoutes.id, { onDelete: "set null" }),
  /** 1 for the first taxi on the route that day, 2 for the next, and so on. */
  loadNumber: integer("load_number"),
  /** The departure time passengers picked ("about 07:00"). `departureAt` is the live estimate. */
  slotAt: timestamp("slot_at", { withTimezone: true }),
  /** Seats the marshal filled with people who walked up and paid cash (counted in seatsBooked). */
  walkUpSeats: integer("walk_up_seats").notNull().default(0),
  /** When the marshal sent the taxi off. `departureAt` is only the estimate until then. */
  departedAt: timestamp("departed_at", { withTimezone: true }),
  /** When someone confirmed the taxi arrived. A trip that is only closed by time has none. */
  arrivedAt: timestamp("arrived_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const bookings = pgTable("bookings", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicId: varchar("public_id", { length: 32 }).notNull().unique(),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }).notNull(),
  passengerId: uuid("passenger_id").references(() => passengers.id, { onDelete: "restrict" }).notNull(),
  seats: integer("seats").notNull().default(1),
  amountCents: integer("amount_cents").notNull(),
  paymentStatus: varchar("payment_status", { length: 40 }).notNull().default("Pending"),
  status: varchar("status", { length: 40 }).notNull().default("Awaiting payment"),
  /** "Online" (PayFast) or "Cash" (paid to the marshal at the rank). */
  paymentMethod: varchar("payment_method", { length: 20 }).notNull().default("Online"),
  /** Part of amountCents that is Vaya's booking fee, not the taxi fare. */
  bookingFeeCents: integer("booking_fee_cents").notNull().default(0),
  /** When the marshal checked the passenger in at the rank. */
  checkedInAt: timestamp("checked_in_at", { withTimezone: true }),
  /**
   * Taxi seats only. Until the passenger pays or checks in, the seat is held up to this time:
   * the pay-by time for an online booking, the be-at-the-rank time for a cash one.
   */
  holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true }),
  /** The leaving time the passenger was last told. A taxi that goes before it has not been missed. */
  promisedAt: timestamp("promised_at", { withTimezone: true }),
  /** Why a seat ended without travelling: "Expired", "No-show", "Passenger", "Marshal". */
  closedReason: varchar("closed_reason", { length: 40 }),
  /** Set when the seat was moved to another taxi because the first one left early. */
  movedAt: timestamp("moved_at", { withTimezone: true }),
  /** Taxi seats: the town on the way where this passenger gets off; null for the route's last town. */
  dropOffStop: varchar("drop_off_stop", { length: 120 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicId: varchar("public_id", { length: 32 }).notNull().unique(),
  bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "restrict" }).notNull(),
  amountCents: integer("amount_cents").notNull(),
  method: varchar("method", { length: 60 }).notNull(),
  status: varchar("status", { length: 40 }).notNull().default("Pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const safetyCases = pgTable("safety_cases", {
  id: uuid("id").defaultRandom().primaryKey(),
  publicId: varchar("public_id", { length: 32 }).notNull().unique(),
  subject: varchar("subject", { length: 220 }).notNull(),
  tripId: uuid("trip_id").references(() => trips.id, { onDelete: "set null" }),
  tripLabel: varchar("trip_label", { length: 240 }).notNull(),
  priority: varchar("priority", { length: 20 }).notNull().default("Medium"),
  owner: varchar("owner", { length: 120 }).notNull().default("Unassigned"),
  note: text("note"),
  status: varchar("status", { length: 40 }).notNull().default("Open"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const activityLogs = pgTable("activity_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  eventType: varchar("event_type", { length: 80 }).notNull(),
  title: varchar("title", { length: 180 }).notNull(),
  detail: varchar("detail", { length: 320 }).notNull(),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
