import { NextResponse } from "next/server";

import { getProductConfig } from "@/config/product";
import { getCurrentSession } from "@/features/auth/guard";
import {
  getOwnReadyExport,
} from "@/features/lifecycle/repository";
import { verifyDataExportToken } from "@/features/lifecycle/token";
import { createPrivatePhotoStorage } from "@/features/profile/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!getProductConfig().features.dataExport) {
    return new NextResponse(null, { status: 404 });
  }
  const session = await getCurrentSession();
  if (
    !session ||
    session.user.role !== "member" ||
    session.user.accountStatus !== "active"
  ) {
    return new NextResponse(null, { status: 404 });
  }
  const { id } = await context.params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (
    !verifyDataExportToken(token, {
      exportId: id,
      userId: session.user.id,
    })
  ) {
    return new NextResponse(null, { status: 404 });
  }
  const exportRequest = await getOwnReadyExport({
    actorUserId: session.user.id,
    exportId: id,
  });
  if (!exportRequest?.storageKey) {
    return new NextResponse(null, { status: 404 });
  }
  const stored = await createPrivatePhotoStorage().get(
    exportRequest.storageKey,
  );
  if (!stored) return new NextResponse(null, { status: 404 });
  return new NextResponse(Buffer.from(stored.bytes), {
    status: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="my-data-${id}.json"`,
      "Cache-Control": "private, no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
