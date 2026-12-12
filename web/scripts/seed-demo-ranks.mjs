// Demo taxi associations, ranks and routes for testing the rank booking flow.
//
//   npm run db:seed:ranks                         add or refresh the demo data
//   npm run db:seed:ranks -- --sales              also turn taxi seat sales on
//   npm run db:seed:ranks -- --marshal=you@x.com  also make that app account a marshal
//                            --rank=wanderers     ... at the rank whose name contains this (default: Bosman)
//   npm run db:seed:ranks -- --remove             delete the demo data again (--force: paid bookings too)
//
// The data and what is created are described in demo-ranks.mjs.
import { neon } from "@neondatabase/serverless";
import nextEnv from "@next/env";
import { fileURLToPath } from "node:url";
import { removeDemoRanks, seedDemoRanks } from "./demo-ranks.mjs";

nextEnv.loadEnvConfig(fileURLToPath(new URL("../", import.meta.url)));

// The same database the app reads, so the demo ranks show up where you test.
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");
const sql = neon(process.env.DATABASE_URL);
const run = (text, params = []) => sql.query(text, params);

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name) => args.find((arg) => arg.startsWith(`--${name}=`))?.split("=").slice(1).join("=").trim();

if (flag("remove")) await removeDemoRanks(run, { force: flag("force") });
else await seedDemoRanks(run, { marshal: option("marshal"), rank: option("rank") ?? "bosman", sales: flag("sales") });
