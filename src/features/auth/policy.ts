export type AccountAccessInput = {
  phoneNumberVerified: boolean;
  accountStatus: "active" | "suspended" | "deleted";
};

export type AccountAccessDecision =
  | "allow"
  | "verify_phone"
  | "account_unavailable";

export type AccessRole = "member" | "operator" | "admin";

export function roleHomePath(role: AccessRole): "/dashboard" | "/admin" {
  return role === "member" ? "/dashboard" : "/admin";
}

export function decideAccountAccess(
  account: AccountAccessInput,
): AccountAccessDecision {
  if (account.accountStatus !== "active") {
    return "account_unavailable";
  }

  if (!account.phoneNumberVerified) {
    return "verify_phone";
  }

  return "allow";
}
