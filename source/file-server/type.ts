import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import type { FileStorage } from "@sharadox/file-web-library/file-storage/type";

/** What the file functions work with: the database, the storage, and where this deployment's files go. */
export interface FileServer {
  /** The database, its search path at the schema `FILE_MIGRATIONS` were applied to. */
  database: Kysely<FileDatabase>;
  fileStorage: FileStorage;
  /** The git branch this deployment runs from (`index`, `development`, `<feature>.development`; `fileStorageBranch`). */
  branch: string;
  /** The application's area, the keys' second segment (`platform`), the same for every file of the schema. */
  area: string;
}
