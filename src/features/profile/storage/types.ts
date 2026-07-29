export type StoredPhoto = {
  bytes: Uint8Array;
  contentType: string;
};

export interface PrivatePhotoStorage {
  put(key: string, photo: StoredPhoto): Promise<void>;
  get(key: string): Promise<StoredPhoto | null>;
  delete(key: string): Promise<void>;
}
