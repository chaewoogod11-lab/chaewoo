import { z } from "zod";

import { getServerEnv } from "@/config/env";
import { requireApiSession } from "@/features/auth/api-guard";
import { verifyProposalPhotoToken } from "@/features/matching/photo-token";
import { getProposalPhotoForRecipient } from "@/features/matching/repository";
import { createPrivatePhotoStorage } from "@/features/profile/storage";

export const runtime = "nodejs";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string; photoId: string }> },
) {
  const auth = await requireApiSession();
  if (auth.response) return auth.response;
  const params = await context.params;
  const proposalId = z.string().uuid().safeParse(params.id).data;
  const photoId = z.string().uuid().safeParse(params.photoId).data;
  const url = new URL(request.url);
  const expires = z.coerce.number().int().safeParse(url.searchParams.get("expires")).data;
  const signature = url.searchParams.get("signature");
  if (!proposalId || !photoId || !expires || !signature) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }
  const valid = verifyProposalPhotoToken(
    {
      proposalId,
      photoId,
      userId: auth.session.user.id,
      expires,
      signature,
    },
    getServerEnv().BETTER_AUTH_SECRET,
  );
  if (!valid) return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  const photo = await getProposalPhotoForRecipient({
    actorUserId: auth.session.user.id,
    proposalId,
    photoId,
  });
  if (!photo) return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  const stored = await createPrivatePhotoStorage().get(photo.storageKey);
  if (!stored) return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  return new Response(Buffer.from(stored.bytes), {
    headers: {
      "cache-control": "private, no-store, max-age=0",
      "content-disposition": "inline",
      "content-length": String(stored.bytes.byteLength),
      "content-type": photo.contentType,
      "x-content-type-options": "nosniff",
    },
  });
}
