import type { FileTypeIdentifier } from "@sharadox/file-web-library/file-type/type";
import type { UploadAddress } from "@sharadox/file-web-library/file-storage/type";

/** An upload to start: what the browser says of the file, and what may be uploaded. */
export interface UploadCreate {
  /** The content type the browser declares (`file.type`), which the address signs. */
  declaredType: string;
  /** The file's name (`file.name`), 1 to 255 characters, ending in one of its type's extensions. */
  fileName: string;
  /** Its size in bytes (`file.size`), which the address signs. */
  byteSize: number;
  /** The types it may be (`IMAGE_FILE_TYPES` by default). */
  types?: readonly FileTypeIdentifier[];
  /** The largest file, in bytes (`UPLOAD_MAXIMUM_BYTES` by default). */
  maximumBytes?: number;
  /** The largest PDF, in bytes (`maximumBytes` by default). */
  maximumPdfBytes?: number;
  /** How long the address works, in seconds (15 minutes by default). */
  expiresInSeconds?: number;
  now?: number;
}

/** Why an upload was refused before it started. */
export type UploadCreateRefusal = "empty" | "size" | "type" | "extension" | "name";

/** The upload started, with where the browser sends its bytes, or why it can't be. */
export type UploadCreated =
  | { created: true; uploadId: string; address: UploadAddress; expiresAt: Date }
  | { created: false; reason: UploadCreateRefusal };
