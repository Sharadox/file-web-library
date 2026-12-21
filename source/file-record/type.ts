import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";

/** A file to record: what it is for, what it is, and what links it to its owner. */
export interface FileRecording<Schema extends FileDatabase = FileDatabase> {
  /** The thing in the area (`item-photo`, `quotation`): its objects' third key segment, a kebab-case identifier. */
  thing: string;
  /** The media type, from the content (`image/png`): one of `FILE_TYPES`, which gives the object's extension. */
  contentType: string;
  byteSize: number;
  /** The name it was uploaded with (none for a file the application made). */
  originalName?: string;
  /** Links the new file to what it belongs to (a row of the application's own table), in the same transaction. */
  link?(transaction: Kysely<Schema>, fileId: string): Promise<void>;
  now?: number;
}

/** A stored file's row with its thing and type (media type and extension), and the key of its object. */
export interface StoredFile {
  fileId: string;
  branch: string;
  thing: string;
  contentType: string;
  extension: string;
  byteSize: number;
  /** The name it was uploaded with, when it was uploaded. */
  originalName?: string;
  createdAt: Date;
  /** `<branch>/<area>/<thing>/<file id>.<extension>` (see `fileKey`). */
  key: string;
}

/** Which files to read: by id, or every one of a branch. */
export type FileFilter = { fileIds: readonly string[] } | { branch: string };
