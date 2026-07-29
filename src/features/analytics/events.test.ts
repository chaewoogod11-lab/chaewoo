import { describe, expect, it } from "vitest";

import { analyticsEventInputSchema } from "./events";

describe("privacy-conscious analytics events", () => {
  it("accepts allowlisted operational identifiers", () => {
    expect(
      analyticsEventInputSchema.parse({
        eventName: "introduction_accepted",
        userId: "11111111-1111-4111-8111-111111111111",
        route: "/introductions/example",
        properties: {
          proposalId: "77777777-7777-4777-8777-777777777777",
        },
      }).eventName,
    ).toBe("introduction_accepted");
  });

  it.each([
    ["phoneNumber", "010-1234-5678"],
    ["email", "member@example.com"],
    ["reportDescription", "private report"],
    ["answer", "questionnaire text"],
    ["photoUrl", "https://example.com/private.jpg"],
  ])("rejects prohibited property %s", (key, value) => {
    expect(
      analyticsEventInputSchema.safeParse({
        eventName: "feedback_submitted",
        properties: { [key]: value },
      }).success,
    ).toBe(false);
  });
});
