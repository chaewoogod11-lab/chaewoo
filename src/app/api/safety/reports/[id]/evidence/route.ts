import { z } from "zod";

import { getProductConfig } from "@/config/product";
import { requireApiRole } from "@/features/auth/api-guard";
import { uploadReportEvidence } from "@/features/safety/repository";

export const runtime = "nodejs";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!getProductConfig().features.safetyEvidenceUpload) {
    return Response.json({ error: "FEATURE_DISABLED" }, { status: 404 });
  }
  const auth = await requireApiRole(["member"]);
  if (auth.response) return auth.response;
  const reportId = z.string().uuid().safeParse((await context.params).id);
  if (!reportId.success) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 25 * 1024 * 1024) {
    return Response.json({ error: "EVIDENCE_TOO_LARGE" }, { status: 413 });
  }
  const formData = await request.formData();
  const file = formData.get("evidence");
  if (!(file instanceof File) || file.size === 0) {
    return Response.json({ error: "EVIDENCE_REQUIRED" }, { status: 400 });
  }
  try {
    const evidenceId = await uploadReportEvidence({
      actorUserId: auth.session.user.id,
      reportId: reportId.data,
      bytes: new Uint8Array(await file.arrayBuffer()),
      declaredContentType: file.type,
    });
    return Response.json({ evidenceId }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Error &&
      [
        "REPORT_NOT_FOUND",
        "EVIDENCE_FILE_COUNT_EXCEEDED",
        "EVIDENCE_TOTAL_SIZE_EXCEEDED",
        "EVIDENCE_SIZE_INVALID",
        "EVIDENCE_TYPE_INVALID",
        "EVIDENCE_SIGNATURE_MISMATCH",
        "EVIDENCE_SIGNATURE_INVALID",
        "EVIDENCE_REJECTED",
      ].includes(error.message)
    ) {
      return Response.json(
        { error: "EVIDENCE_INVALID" },
        { status: error.message === "REPORT_NOT_FOUND" ? 404 : 400 },
      );
    }
    throw error;
  }
}
