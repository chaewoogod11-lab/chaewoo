import { spawnSync } from "node:child_process";

import postgres from "postgres";

import { getServerEnv } from "../src/config/env";
import { assertDemoResetAllowed } from "../src/features/demo/safety";

function run(command: string, args: string[]) {
  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
}

async function main() {
  const env = getServerEnv();
  const databaseName = assertDemoResetAllowed({
    enabled: env.DEMO_MODE_ENABLED,
    nodeEnvironment: env.NODE_ENV,
    applicationEnvironment: env.APP_ENV,
    databaseUrl: env.DATABASE_URL,
    ...(env.DEMO_DATABASE_NAME
      ? { approvedDatabaseName: env.DEMO_DATABASE_NAME }
      : {}),
    ...(process.env.DEMO_RESET_CONFIRMATION
      ? { confirmation: process.env.DEMO_RESET_CONFIRMATION }
      : {}),
  });

  const sql = postgres(env.DATABASE_URL, { max: 1 });
  try {
    await sql.unsafe("drop schema public cascade");
    await sql.unsafe("drop schema if exists drizzle cascade");
    await sql.unsafe("create schema public");
  } finally {
    await sql.end();
  }

  console.log(`Reset approved local demo database: ${databaseName}`);
  run("pnpm", ["db:migrate"]);
  run("pnpm", ["seed:dev"]);
  run("pnpm", ["demo:verify"]);
}

void main();
