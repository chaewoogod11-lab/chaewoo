import "server-only";

import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import type { PrivatePhotoStorage, StoredPhoto } from "./types";

export class LocalPrivatePhotoStorage implements PrivatePhotoStorage {
  readonly #root: string;

  constructor(root: string) {
    this.#root = path.resolve(root);
  }

  #resolve(key: string): string {
    if (!/^[a-f0-9-]{36}$/.test(key)) {
      throw new Error("INVALID_STORAGE_KEY");
    }

    const resolved = path.resolve(this.#root, key);
    if (!resolved.startsWith(`${this.#root}${path.sep}`)) {
      throw new Error("INVALID_STORAGE_KEY");
    }

    return resolved;
  }

  async put(key: string, photo: StoredPhoto): Promise<void> {
    await mkdir(this.#root, { recursive: true, mode: 0o700 });
    await writeFile(this.#resolve(key), photo.bytes, {
      mode: 0o600,
      flag: "wx",
    });
  }

  async get(key: string): Promise<StoredPhoto | null> {
    try {
      const bytes = await readFile(this.#resolve(key));
      const contentType = detectStoredContentType(bytes);
      return { bytes, contentType };
    } catch (error) {
      if (isNotFound(error)) {
        return null;
      }
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.#resolve(key));
    } catch (error) {
      if (!isNotFound(error)) {
        throw error;
      }
    }
  }
}

function isNotFound(error: unknown): error is NodeJS.ErrnoException {
  return (
    error instanceof Error &&
    "code" in error &&
    (error as NodeJS.ErrnoException).code === "ENOENT"
  );
}

function detectStoredContentType(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  ) {
    return "application/pdf";
  }
  if (
    bytes[0] === 0x7b ||
    bytes[0] === 0x5b ||
    (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf)
  ) {
    return "application/json";
  }
  return "image/webp";
}
