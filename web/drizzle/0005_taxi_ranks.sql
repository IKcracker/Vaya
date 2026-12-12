CREATE TABLE "associations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(160) NOT NULL,
	"region" varchar(120) DEFAULT '' NOT NULL,
	"contact_name" varchar(160) DEFAULT '' NOT NULL,
	"contact_phone" varchar(40) DEFAULT '' NOT NULL,
	"status" varchar(40) DEFAULT 'Active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "associations_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "rank_staff" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"association_id" uuid NOT NULL,
	"rank_id" uuid,
	"name" varchar(160) NOT NULL,
	"email" varchar(255) NOT NULL,
	"phone" varchar(40) DEFAULT '' NOT NULL,
	"role" varchar(40) DEFAULT 'Marshal' NOT NULL,
	"status" varchar(40) DEFAULT 'Active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rank_staff_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "ranks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"association_id" uuid NOT NULL,
	"name" varchar(160) NOT NULL,
	"city" varchar(120) NOT NULL,
	"address" varchar(240) DEFAULT '' NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"status" varchar(40) DEFAULT 'Active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "taxi_routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_id" varchar(32) NOT NULL,
	"association_id" uuid NOT NULL,
	"rank_id" uuid NOT NULL,
	"from_city" varchar(120) NOT NULL,
	"to_city" varchar(120) NOT NULL,
	"drop_off" varchar(240) DEFAULT '' NOT NULL,
	"fare_cents" integer NOT NULL,
	"booking_fee_cents" integer DEFAULT 1000 NOT NULL,
	"seat_capacity" integer DEFAULT 15 NOT NULL,
	"first_departure" varchar(5) DEFAULT '05:00' NOT NULL,
	"last_departure" varchar(5) DEFAULT '17:00' NOT NULL,
	"fill_minutes" integer DEFAULT 60 NOT NULL,
	"duration_minutes" integer DEFAULT 240 NOT NULL,
	"status" varchar(40) DEFAULT 'Active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "taxi_routes_public_id_unique" UNIQUE("public_id")
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "payment_method" varchar(20) DEFAULT 'Online' NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "booking_fee_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "checked_in_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "route_id" uuid;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "load_number" integer;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "slot_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "walk_up_seats" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "departed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rank_staff" ADD CONSTRAINT "rank_staff_association_id_associations_id_fk" FOREIGN KEY ("association_id") REFERENCES "public"."associations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rank_staff" ADD CONSTRAINT "rank_staff_rank_id_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."ranks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranks" ADD CONSTRAINT "ranks_association_id_associations_id_fk" FOREIGN KEY ("association_id") REFERENCES "public"."associations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taxi_routes" ADD CONSTRAINT "taxi_routes_association_id_associations_id_fk" FOREIGN KEY ("association_id") REFERENCES "public"."associations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "taxi_routes" ADD CONSTRAINT "taxi_routes_rank_id_ranks_id_fk" FOREIGN KEY ("rank_id") REFERENCES "public"."ranks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_route_id_taxi_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."taxi_routes"("id") ON DELETE set null ON UPDATE no action;