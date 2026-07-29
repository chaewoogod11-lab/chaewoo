import "server-only";

import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { getServerEnv } from "@/config/env";
import * as schema from "@/db/schema";

const globalDatabase = globalThis as typeof globalThis & {
  matchmakingSql?: ReturnType<typeof postgres>;
};

const sqlClient =
  globalDatabase.matchmakingSql ??
  postgres(getServerEnv().DATABASE_URL, {
    connect_timeout: 10,
    idle_timeout: 20,
    max: 10,
    prepare: false,
  });

if (process.env.NODE_ENV !== "production") {
  globalDatabase.matchmakingSql = sqlClient;
}

export const db = drizzle(sqlClient, { schema });
