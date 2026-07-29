import { describe, expect, it } from "vitest";

import { createPrivatePhotoStorage } from "./index";

describe("profile photo storage configuration", () => {
  it("allows local private storage only in development or tests", () => {
    expect(
      createPrivatePhotoStorage({
        NODE_ENV: "development",
        PROFILE_STORAGE_DRIVER: "local",
        LOCAL_PRIVATE_STORAGE_DIR: "/tmp/matchmaking-photo-test",
      }),
    ).toBeDefined();

    expect(() =>
      createPrivatePhotoStorage({
        NODE_ENV: "production",
        PROFILE_STORAGE_DRIVER: "local",
      }),
    ).toThrow("LOCAL_PHOTO_STORAGE_FORBIDDEN_IN_PRODUCTION");
  });

  it("has no implicit production fallback", () => {
    expect(() =>
      createPrivatePhotoStorage({
        NODE_ENV: "production",
      }),
    ).toThrow("PROFILE_STORAGE_DRIVER_REQUIRED");
  });

  it("requires HTTPS for the production HTTP provider", () => {
    expect(() =>
      createPrivatePhotoStorage({
        NODE_ENV: "production",
        PROFILE_STORAGE_DRIVER: "http",
        PROFILE_STORAGE_HTTP_URL: "http://storage.example.com",
        PROFILE_STORAGE_HTTP_SECRET: "test-secret",
      }),
    ).toThrow("PHOTO_STORAGE_HTTPS_REQUIRED");
  });
});
