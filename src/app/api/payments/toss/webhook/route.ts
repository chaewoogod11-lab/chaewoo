import { z } from "zod";

import { getConnectionConfig } from "@/features/connection/config";
import { storeAndProcessPaymentEvent } from "@/features/connection/repository";

export const runtime = "nodejs";

const webhookSchema = z.object({
  eventType: z.string().min(1).max(100),
  createdAt: z.string().datetime({ offset: true }),
  data: z.object({
    paymentKey: z.string().min(1).max(200),
    orderId: z.string().min(6).max(64),
    status: z.string().min(1).max(50),
  }),
});

export async function POST(request: Request) {
  let config;
  try {
    config = getConnectionConfig();
  } catch {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (config.provider !== "toss" || !config.tossWebhookEnabled) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const transmissionId = request.headers.get(
    "tosspayments-webhook-transmission-id",
  );
  if (!transmissionId || transmissionId.length > 200) {
    return Response.json({ error: "INVALID_EVENT" }, { status: 400 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (contentLength > 128 * 1024) {
    return Response.json({ error: "EVENT_TOO_LARGE" }, { status: 413 });
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return Response.json({ error: "INVALID_EVENT" }, { status: 400 });
  }
  if (raw.length > 128 * 1024) {
    return Response.json({ error: "EVENT_TOO_LARGE" }, { status: 413 });
  }
  let parsed: z.infer<typeof webhookSchema>;
  try {
    parsed = webhookSchema.parse(JSON.parse(raw));
  } catch {
    return Response.json({ error: "INVALID_EVENT" }, { status: 400 });
  }

  try {
    const result = await storeAndProcessPaymentEvent({
      providerEventId: transmissionId,
      eventType: parsed.eventType,
      occurredAt: new Date(parsed.createdAt),
      orderId: parsed.data.orderId,
      paymentKey: parsed.data.paymentKey,
      reportedStatus: parsed.data.status,
    });
    return Response.json({ received: true, result });
  } catch {
    return Response.json(
      { received: false, error: "PROCESSING_RETRY_REQUIRED" },
      { status: 503 },
    );
  }
}
