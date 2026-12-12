// The database the web app's data layer talks to during tests: a Postgres that lives in memory,
// built from the committed migrations. Nothing here touches a real database.
//
// It runs on one connection, so it proves the rules, not what happens when two requests race.
// Races over the last seat need a real Postgres with several connections.
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { WEB } from "./hooks.mjs";

const schema = await import(pathToFileURL(path.join(WEB, "lib/db/schema.ts")).href);

export const client = new PGlite();
export const db = drizzle(client, { schema });

export function getDb() {
  return db;
}

export function isDatabaseConfigured() {
  return true;
}

export async function checkDatabaseConnection() {
  return true;
}

export async function withDbTransaction<T>(operation: (tx: any) => Promise<T>): Promise<T> {
  return db.transaction(operation as any) as Promise<T>;
}

/** Applies every committed migration in order, as `npm run db:migrate` does. Returns their names. */
export async function migrate() {
  const folder = path.join(WEB, "drizzle");
  const journal = JSON.parse(fs.readFileSync(path.join(folder, "meta/_journal.json"), "utf8"));
  for (const entry of journal.entries) {
    const sqlText = fs.readFileSync(path.join(folder, `${entry.tag}.sql`), "utf8");
    for (const statement of sqlText.split("--> statement-breakpoint")) {
      if (statement.trim()) await client.exec(statement);
    }
  }
  return journal.entries.map((entry: { tag: string }) => entry.tag) as string[];
}
