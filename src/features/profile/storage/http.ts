import "server-only";

import type { PrivatePhotoStorage, StoredPhoto } from "./types";

export class HttpPrivatePhotoStorage implements PrivatePhotoStorage {
  constructor(
    private readonly baseUrl: string,
    private readonly secret: string,
  ) {}

  #url(key: string): URL {
    return new URL(`/private-profile-photos/${encodeURIComponent(key)}`, this.baseUrl);
  }

  async put(key: string, photo: StoredPhoto): Promise<void> {
    const response = await fetch(this.#url(key), {
      method: "PUT",
      headers: {
        authorization: `Bearer ${this.secret}`,
        "content-type": photo.contentType,
      },
      body: Buffer.from(photo.bytes),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error("PHOTO_STORAGE_WRITE_FAILED");
    }
  }

  async get(key: string): Promise<StoredPhoto | null> {
    const response = await fetch(this.#url(key), {
      headers: { authorization: `Bearer ${this.secret}` },
      cache: "no-store",
    });

    if (response.status === 404) return null;
    if (!response.ok) throw new Error("PHOTO_STORAGE_READ_FAILED");

    return {
      bytes: new Uint8Array(await response.arrayBuffer()),
      contentType: response.headers.get("content-type") ?? "application/octet-stream",
    };
  }

  async delete(key: string): Promise<void> {
    const response = await fetch(this.#url(key), {
      method: "DELETE",
      headers: { authorization: `Bearer ${this.secret}` },
      cache: "no-store",
    });

    if (!response.ok && response.status !== 404) {
      throw new Error("PHOTO_STORAGE_DELETE_FAILED");
    }
  }
}
