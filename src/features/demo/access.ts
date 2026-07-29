import "server-only";

import { notFound } from "next/navigation";

import { getDemoAccess } from "./runtime";

export { getDemoAccess };

export function requireDemoAccess(): { databaseName: string } {
  const result = getDemoAccess();
  if (!result.allowed) notFound();
  return { databaseName: result.databaseName };
}
