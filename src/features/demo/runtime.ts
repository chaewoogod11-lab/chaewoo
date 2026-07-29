import "server-only";

import { getServerEnv } from "@/config/env";

import { evaluateDemoSafety } from "./safety";

export function getDemoAccess() {
  const env = getServerEnv();
  return evaluateDemoSafety({
    enabled: env.DEMO_MODE_ENABLED,
    nodeEnvironment: env.NODE_ENV,
    applicationEnvironment: env.APP_ENV,
    databaseUrl: env.DATABASE_URL,
    ...(env.DEMO_DATABASE_NAME
      ? { approvedDatabaseName: env.DEMO_DATABASE_NAME }
      : {}),
  });
}
