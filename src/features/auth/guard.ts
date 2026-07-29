import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";

import {
  decideAccountAccess,
  roleHomePath,
  type AccessRole,
} from "@/features/auth/policy";
import { auth } from "@/features/auth/server";

export type AppRole = AccessRole;

export async function getCurrentSession() {
  return auth.api.getSession({
    headers: await headers(),
  });
}

export async function requireVerifiedSession() {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  const access = decideAccountAccess({
    phoneNumberVerified: session.user.phoneNumberVerified === true,
    accountStatus: session.user.accountStatus,
  });

  if (access === "verify_phone") {
    redirect("/verify-phone");
  }

  if (access === "account_unavailable") {
    redirect("/account-unavailable");
  }

  return session;
}

export async function requireRole(allowedRoles: readonly AppRole[]) {
  const session = await requireVerifiedSession();

  if (!allowedRoles.includes(session.user.role)) {
    redirect(roleHomePath(session.user.role));
  }

  return session;
}
