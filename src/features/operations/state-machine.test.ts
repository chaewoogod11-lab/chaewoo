import { describe, expect, it } from "vitest";

import { afterJobFailure, retryDelayMs } from "./state-machine";

describe("operational job retry policy", () => {
  it("retries until max attempts and then dead-letters", () => {
    expect(afterJobFailure({ attempts: 2, maxAttempts: 3 })).toBe("failed");
    expect(afterJobFailure({ attempts: 3, maxAttempts: 3 })).toBe("dead");
  });

  it("uses bounded exponential backoff", () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(4)).toBe(8 * 60_000);
    expect(retryDelayMs(20)).toBe(60 * 60_000);
  });
});
