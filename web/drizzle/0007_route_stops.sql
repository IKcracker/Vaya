ALTER TABLE "bookings" ADD COLUMN "drop_off_stop" varchar(120);--> statement-breakpoint
ALTER TABLE "taxi_routes" ADD COLUMN "stops" jsonb DEFAULT '[]'::jsonb NOT NULL;