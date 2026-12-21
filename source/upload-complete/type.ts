import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import type { StoredFile } from "@sharadox/file-web-library/file-record/type";
import type { UploadCheckOptions, UploadRefusal } from "@sharadox/file-web-library/upload-check/type";

/** An upload to complete: which, what it becomes, and the checks it must pass (as `checkUpload`'s). */
export interface UploadComplete<Schema extends FileDatabase = FileDatabase> extends Omit<
  UploadCheckOptions,
  "declaredType" | "fileName"
> {
  uploadId: string;
  /** The thing the file is for (`item-photo`). */
  thing: string;
  /** The name to keep (the uploaded file's name by default). */
  originalName?: string;
  /** Links the new file to what it belongs to, in the transaction that records it. */
  link?(transaction: Kysely<Schema>, fileId: string): Promise<void>;
  now?: number;
}

/** The file it became (with an image's size), or why not. */
export type UploadCompleted =
  | { completed: true; file: StoredFile; width?: number; height?: number }
  | {
      completed: false;
      /**
       * `upload`: no such upload on this branch (or already completed); `object`: nothing uploaded yet (the upload
       * stays, to try again); otherwise why `checkUpload` refused it (the bytes and the upload are deleted).
       */
      reason: "upload" | "object" | UploadRefusal;
    };
