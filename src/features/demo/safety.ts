export type DemoSafetyInput = {
  enabled: boolean;
  nodeEnvironment: "development" | "test" | "production";
  applicationEnvironment: "development" | "staging" | "production";
  databaseUrl: string;
  approvedDatabaseName?: string;
};

const LOCAL_DATABASE_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);
const DEMO_DATABASE_NAME = /^matchmaking_demo(?:_[a-z0-9_]+)?$/;

export function evaluateDemoSafety(input: DemoSafetyInput): {
  allowed: boolean;
  databaseName: string;
  reason?: string;
} {
  let database: URL;
  try {
    database = new URL(input.databaseUrl);
  } catch {
    return { allowed: false, databaseName: "", reason: "INVALID_DATABASE_URL" };
  }
  const databaseName = database.pathname.slice(1);
  if (!input.enabled) {
    return { allowed: false, databaseName, reason: "DEMO_DISABLED" };
  }
  if (
    input.nodeEnvironment === "production" ||
    input.applicationEnvironment !== "development"
  ) {
    return { allowed: false, databaseName, reason: "PRODUCTION_OR_STAGING" };
  }
  if (!LOCAL_DATABASE_HOSTS.has(database.hostname)) {
    return { allowed: false, databaseName, reason: "NON_LOCAL_DATABASE" };
  }
  if (
    !input.approvedDatabaseName ||
    input.approvedDatabaseName !== databaseName ||
    !DEMO_DATABASE_NAME.test(databaseName)
  ) {
    return { allowed: false, databaseName, reason: "UNAPPROVED_DATABASE" };
  }
  return { allowed: true, databaseName };
}

export function assertDemoResetAllowed(
  input: DemoSafetyInput & { confirmation?: string },
): string {
  const result = evaluateDemoSafety(input);
  if (!result.allowed) {
    throw new Error(`DEMO_RESET_REFUSED:${result.reason}`);
  }
  if (input.confirmation !== `RESET_${result.databaseName.toUpperCase()}`) {
    throw new Error("DEMO_RESET_REFUSED:CONFIRMATION_REQUIRED");
  }
  return result.databaseName;
}
