import {
  requireApiRole,
  requireApiSession,
} from "@/features/auth/api-guard";
import {
  getPhotoForAuthorizedActor,
  removeOwnPhoto,
} from "@/features/profile/repository";
import { createPrivatePhotoStorage } from "@/features/profile/storage";
import { z } from "zod";

export const runtime = "nodejs";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parsePhotoId(context: RouteContext): Promise<string | null> {
  const { id } = await context.params;
  return z.string().uuid().safeParse(id).data ?? null;
}

export async function GET(_request: Request, context: RouteContext) {
  const auth = await requireApiSession();
  if (auth.response) return auth.response;

  const photoId = await parsePhotoId(context);
  if (!photoId) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }

  let photo;
  try {
    photo = await getPhotoForAuthorizedActor({
      photoId,
      actorUserId: auth.session.user.id,
      actorRole: auth.session.user.role,
    });
  } catch {
    return Response.json({ error: "PHOTO_FORBIDDEN" }, { status: 403 });
  }
  if (!photo) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }

  const stored = await createPrivatePhotoStorage().get(photo.storageKey);
  if (!stored) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }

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

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requireApiRole(["member"]);
  if (auth.response) return auth.response;

  const photoId = await parsePhotoId(context);
  if (!photoId) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }

  let removed;
  try {
    removed = await removeOwnPhoto(auth.session.user.id, photoId);
  } catch (error) {
    if (error instanceof Error && error.message === "PROFILE_FORBIDDEN") {
      return Response.json({ error: "PHOTO_FORBIDDEN" }, { status: 403 });
    }
    if (error instanceof Error && error.message === "PROFILE_NOT_EDITABLE") {
      return Response.json({ error: "PROFILE_NOT_EDITABLE" }, { status: 409 });
    }
    throw error;
  }

  if (!removed) {
    return Response.json({ error: "PHOTO_NOT_FOUND" }, { status: 404 });
  }
  if (removed.shouldDeleteStoredObject) {
    await createPrivatePhotoStorage().delete(removed.photo.storageKey);
  }
  return Response.json({ ok: true });
}
