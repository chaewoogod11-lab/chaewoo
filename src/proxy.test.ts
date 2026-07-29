import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { proxy } from "./proxy";

describe("protected page routing", () => {
  it.each([
    "/dashboard",
    "/onboarding/basic",
    "/onboarding/photos",
    "/settings",
    "/admin",
    "/admin/reviews",
  ])("redirects an unauthenticated request to login for %s", (path) => {
    const response = proxy(
      new NextRequest(new URL(path, "http://localhost:3000")),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toContain("/login");
  });

  it("does not redirect the public landing page", () => {
    const response = proxy(
      new NextRequest(new URL("/", "http://localhost:3000")),
    );
    expect(response.status).toBe(200);
  });
});
