import "server-only";

import { decideAccountAccess } from "./policy";
import {
  getCurrentSession,
  type AppRole,
} from "./guard";

export type ApiSessionResult =
  | {
      session: NonNullable<Awaited<ReturnType<typeof getCurrentSession>>>;
      response?: never;
    }
  | {
      session?: never;
      response: Response;
    };

export async function requireApiSession(): Promise<ApiSessionResult> {
  const session = await getCurrentSession();
  if (!session) {
    return {
      response: Response.json(
        { error: "AUTHENTICATION_REQUIRED" },
        { status: 401 },
      ),
    };
  }

  const access = decideAccountAccess({
    phoneNumberVerified: session.user.phoneNumberVerified === true,
    accountStatus: session.user.accountStatus,
  });
  if (access !== "allow") {
    return {
      response: Response.json({ error: "ACCOUNT_UNAVAILABLE" }, { status: 403 }),
    };
  }

  return { session };
}

export async function requireApiRole(
  allowedRoles: readonly AppRole[],
): Promise<ApiSessionResult> {
  const result = await requireApiSession();
  if (result.response) return result;
  if (!allowedRoles.includes(result.session.user.role)) {
    return {
      response: Response.json({ error: "FORBIDDEN" }, { status: 403 }),
    };
  }
  return result;
}
