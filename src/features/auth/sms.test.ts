import { describe, expect, it, vi } from "vitest";

import {
  assertSecureSmsWebhook,
  deliverOtpSms,
} from "@/features/auth/sms";

describe("SMS webhook security", () => {
  it("rejects a plaintext production webhook", () => {
    expect(() =>
      assertSecureSmsWebhook({
        nodeEnv: "production",
        url: "http://sms.example.com/messages",
        secret: "a-secure-test-secret",
      }),
    ).toThrow("HTTPS");
  });

  it("rejects short webhook credentials", () => {
    expect(() =>
      assertSecureSmsWebhook({
        nodeEnv: "test",
        url: "http://localhost:9000/messages",
        secret: "short",
      }),
    ).toThrow("too short");
  });

  it("sends a normalized payload with bearer authentication", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, {
      status: 202,
    }));

    await deliverOtpSms(
      {
        phoneNumber: "010-1234-5678",
        code: "123456",
        purpose: "phone-verification",
      },
      {
        nodeEnv: "test",
        url: "http://localhost:9000/messages",
        secret: "a-secure-test-secret",
      },
      fetchMock,
    );

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, options] = fetchMock.mock.calls[0]!;
    const headers = options?.headers as Record<string, string>;
    const body = JSON.parse(String(options?.body)) as {
      to: string;
      template: string;
      variables: { code: string };
    };

    expect(url).toBe("http://localhost:9000/messages");
    expect(headers.authorization).toBe("Bearer a-secure-test-secret");
    expect(body).toMatchObject({
      to: "+821012345678",
      template: "phone-verification",
      variables: { code: "123456" },
    });
  });

  it("does not include sensitive payload data in provider errors", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(null, {
      status: 503,
    }));

    await expect(
      deliverOtpSms(
        {
          phoneNumber: "010-1234-5678",
          code: "654321",
          purpose: "password-reset",
        },
        {
          nodeEnv: "test",
          url: "http://localhost:9000/messages",
          secret: "a-secure-test-secret",
        },
        fetchMock,
      ),
    ).rejects.not.toThrow(/654321|010-1234-5678|\+821012345678/);
  });
});
