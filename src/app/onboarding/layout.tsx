import type { ReactNode } from "react";

import { requireRole } from "@/features/auth/guard";

export default async function OnboardingLayout({
  children,
}: {
  children: ReactNode;
}) {
  await requireRole(["member"]);
  return children;
}
