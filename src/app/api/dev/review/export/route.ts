import { requireRole } from "@/features/auth/guard";
import { requireDemoAccess } from "@/features/demo/access";
import { exportFounderReviewMarkdown } from "@/features/founder-review/repository";

export async function GET() {
  requireDemoAccess();
  await requireRole(["admin"]);
  const body = await exportFounderReviewMarkdown();
  return new Response(body, {
    headers: {
      "cache-control": "private, no-store",
      "content-disposition": 'attachment; filename="FOUNDER_FEEDBACK.md"',
      "content-type": "text/markdown; charset=utf-8",
      "x-content-type-options": "nosniff",
    },
  });
}
