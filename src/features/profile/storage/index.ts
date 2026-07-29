import "server-only";

import path from "node:path";

import { HttpPrivatePhotoStorage } from "./http";
import { LocalPrivatePhotoStorage } from "./local";
import type { PrivatePhotoStorage } from "./types";

export function createPrivatePhotoStorage(
  environment: NodeJS.ProcessEnv = process.env,
): PrivatePhotoStorage {
  const driver = environment.PROFILE_STORAGE_DRIVER;
  const nodeEnvironment = environment.NODE_ENV;

  if (driver === "local") {
    if (nodeEnvironment !== "development" && nodeEnvironment !== "test") {
      throw new Error("LOCAL_PHOTO_STORAGE_FORBIDDEN_IN_PRODUCTION");
    }

    return new LocalPrivatePhotoStorage(
      environment.LOCAL_PRIVATE_STORAGE_DIR ??
        path.join(process.cwd(), ".private-storage"),
    );
  }

  if (driver === "http") {
    const url = environment.PROFILE_STORAGE_HTTP_URL;
    const secret = environment.PROFILE_STORAGE_HTTP_SECRET;

    if (!url || !secret) {
      throw new Error("PHOTO_STORAGE_HTTP_CONFIG_MISSING");
    }

    if (nodeEnvironment === "production" && !url.startsWith("https://")) {
      throw new Error("PHOTO_STORAGE_HTTPS_REQUIRED");
    }

    return new HttpPrivatePhotoStorage(url, secret);
  }

  throw new Error("PROFILE_STORAGE_DRIVER_REQUIRED");
}

export type { PrivatePhotoStorage, StoredPhoto } from "./types";
