import type { FileSendOptions } from "@sharadox/file-web-library/file-send/type";
import type { UploadAddress } from "@sharadox/file-web-library/file-storage/type";
import type { StoredFile } from "@sharadox/file-web-library/file-record/type";
import type { UploadCompleted } from "@sharadox/file-web-library/upload-complete/type";
import type { UploadCreated } from "@sharadox/file-web-library/upload-create/type";

/** What the browser tells the server of a file to upload. */
export interface UploadAnnouncement {
  declaredType: string;
  fileName: string;
  byteSize: number;
}

/** The server's two steps of a direct upload, as server actions (or API calls). */
export interface UploadActions {
  /** Starts it: the application's checks, then `createUpload`. */
  createUpload(announcement: UploadAnnouncement): Promise<UploadCreated>;
  /** Completes it: `completeUpload`, linking the file to what it belongs to. */
  completeUpload(uploadId: string): Promise<UploadCompleted>;
}

/** How the bytes travel: progress, a stop signal, and the sender (`sendFile` by default). */
export interface FileUploadOptions extends FileSendOptions {
  send?(address: UploadAddress, file: Blob, options: FileSendOptions): Promise<boolean>;
}

/** The stored file, or why not (`send`: the bytes didn't reach the storage). */
export type FileUpload =
  | { uploaded: true; file: StoredFile }
  | {
      uploaded: false;
      reason:
        | Extract<UploadCreated, { created: false }>["reason"]
        | "send"
        | Extract<UploadCompleted, { completed: false }>["reason"];
    };
