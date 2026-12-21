/** A stored object's bytes and type. */
export interface StoredObject {
  bytes: Uint8Array;
  contentType: string;
}

/** An object found by listing: its key, when it was stored, and its size in bytes. */
export interface ListedObject {
  key: string;
  lastModified: Date;
  byteSize: number;
}

/** Where a browser sends a file itself (a presigned request): the address, the method, and the headers to send. */
export interface UploadAddress {
  url: string;
  method: "PUT";
  /** Headers the request must carry exactly as given (the content type is signed). */
  headers: Record<string, string>;
}

/** What an upload address allows: exactly this type and this many bytes, for this long. */
export interface UploadAddressOptions {
  contentType: string;
  byteSize: number;
  expiresInSeconds: number;
}

/** How long a read address works, and whether it downloads under a name. */
export interface ReadAddressOptions {
  expiresInSeconds: number;
  /** The file name to download as (`Content-Disposition: attachment`); shown in the browser otherwise. */
  downloadName?: string;
}

/**
 * Where files live (object storage such as S3): every object has a `file` row, and the row is deleted only after
 * its object. `createAmazonS3FileStorage` for deployments, `createMemoryFileStorage` for tests.
 */
export interface FileStorage {
  /** Stores bytes under `key` (objects are immutable: a new file gets a new key). */
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  /** The object under `key`, or undefined. */
  get(key: string): Promise<StoredObject | undefined>;
  /** Copies the object under `from` to `to`, stored with `contentType`; throws when `from` is missing. */
  copy(from: string, to: string, contentType: string): Promise<void>;
  /** Deletes the object under `key`; a missing object is not an error. */
  remove(key: string): Promise<void>;
  /** Every object whose key starts with `prefix` (all pages), by key. */
  list(prefix: string): Promise<ListedObject[]>;
  /** An address a browser uploads one object to itself, past the server's request size limit (a presigned PUT). */
  createUploadAddress(key: string, options: UploadAddressOptions): Promise<UploadAddress>;
  /** A short-lived address to read an object from (a presigned GET), for previews and downloads. */
  createReadAddress(key: string, options: ReadAddressOptions): Promise<string>;
}
