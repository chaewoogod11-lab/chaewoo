import { z } from "zod";

import { requireApiRole } from "@/features/auth/api-guard";
import { createPrivatePhotoStorage } from "@/features/profile/storage";
import { verifyEvidenceAccess } from "@/features/safety/evidence";
import { getEvidenceForAuthorizedViewer } from "@/features/safety/repository";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiRole(["member", "operator", "admin"]);
  if (auth.response) return auth.response;
  const evidenceId = z.string().uuid().safeParse((await context.params).id);
  const url = new URL(request.url);
  const expiresAt = Number(url.searchParams.get("expires"));
  const signature = url.searchParams.get("signature") ?? "";
  if (
    !evidenceId.success ||
    !verifyEvidenceAccess({
      evidenceId: evidenceId.success ? evidenceId.data : "",
      viewerUserId: auth.session.user.id,
      expiresAt,
      signature,
    })
  ) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  try {
    const record = await getEvidenceForAuthorizedViewer({
      actorUserId: auth.session.user.id,
      actorRole: auth.session.user.role,
      evidenceId: evidenceId.data,
      requestMetadata: {
        requestId: request.headers.get("x-request-id") ?? null,
      },
    });
    const stored = await createPrivatePhotoStorage().get(record.storageKey);
    if (!stored) {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    return new Response(Buffer.from(stored.bytes), {
      status: 200,
      headers: {
        "Content-Type": record.contentType,
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "EVIDENCE_NOT_FOUND") {
      return Response.json({ error: "NOT_FOUND" }, { status: 404 });
    }
    throw error;
  }
}
