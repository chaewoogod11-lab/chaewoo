import { randomUUID } from "node:crypto";

import { requireApiRole } from "@/features/auth/api-guard";
import { MAX_PROFILE_PHOTO_BYTES } from "@/features/profile/constants";
import { validateProfilePhoto } from "@/features/profile/photo-validation";
import {
  createOwnPhotoRecord,
  prepareOwnPhotoUpload,
  reorderOwnPhotos,
} from "@/features/profile/repository";
import { createPrivatePhotoStorage } from "@/features/profile/storage";
import { z } from "zod";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const auth = await requireApiRole(["member"]);
  if (auth.response) return auth.response;

  const formData = await request.formData();
  const file = formData.get("photo");
  if (!(file instanceof File)) {
    return Response.json({ error: "PHOTO_REQUIRED" }, { status: 400 });
  }
  if (file.size === 0 || file.size > MAX_PROFILE_PHOTO_BYTES) {
    return Response.json({ error: "PHOTO_SIZE_INVALID" }, { status: 400 });
  }

  let validated;
  try {
    validated = validateProfilePhoto({
      bytes: new Uint8Array(await file.arrayBuffer()),
      declaredContentType: file.type,
    });
  } catch {
    return Response.json({ error: "PHOTO_INVALID" }, { status: 400 });
  }

  let upload;
  try {
    upload = await prepareOwnPhotoUpload(auth.session.user.id);
  } catch (error) {
    if (error instanceof Error && error.message === "PHOTO_LIMIT_REACHED") {
      return Response.json({ error: "PHOTO_LIMIT_REACHED" }, { status: 409 });
    }
    throw error;
  }

  const storage = createPrivatePhotoStorage();
  const storageKey = randomUUID();
  await storage.put(storageKey, {
    bytes: validated.bytes,
    contentType: validated.contentType,
  });

  try {
    const photo = await createOwnPhotoRecord({
      userId: auth.session.user.id,
      profileId: upload.profile.id,
      storageKey,
      position: upload.position,
      contentType: validated.contentType,
      byteSize: validated.byteSize,
      checksumSha256: validated.checksumSha256,
    });
    return Response.json(
      {
        photo: {
          id: photo?.id,
          position: photo?.position,
          contentType: photo?.contentType,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    await storage.delete(storageKey);
    throw error;
  }
}

const photoOrderSchema = z.object({
  photoIds: z.array(z.string().uuid()).length(3),
});

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["member"]);
  if (auth.response) return auth.response;

  const body = await request.json().catch(() => null);
  const parsed = photoOrderSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "PHOTO_ORDER_INVALID" }, { status: 400 });
  }

  try {
    await reorderOwnPhotos(auth.session.user.id, parsed.data.photoIds);
  } catch (error) {
    if (
      error instanceof Error &&
      ["PHOTO_ORDER_INVALID", "PROFILE_FORBIDDEN"].includes(error.message)
    ) {
      return Response.json({ error: "PHOTO_ORDER_INVALID" }, { status: 400 });
    }
    throw error;
  }

  return Response.json({ ok: true });
}
