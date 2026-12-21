import type { ColumnType, Generated } from "kysely";

/** A UUIDv7 id the database makes when not given. */
type Id = Generated<string>;

/** An Application Account the database fills in from the acting one; null when a system job did it. */
type Actor = ColumnType<string | null, string | null | undefined, string | null>;

/**
 * The audit columns every table has (database-web-library's `audit_columns`): when the row was made and by whom, and
 * when and by whom it was last changed (empty until the first update).
 */
export interface Audit {
  created_at: ColumnType<Date, Date | undefined, Date>;
  created_by: Actor;
  last_updated_at: ColumnType<Date | null, never, never>;
  last_updated_by: ColumnType<string | null, never, never>;
}

/** A row named by its identifier, unique without regard to case: a git branch (`development`) or a thing (`job-file`). */
export interface IdentifierTable extends Audit {
  id: Id;
  identifier: string;
}

/**
 * A stored file: its object is in storage at the key derived from this row, its branch, its thing and its type
 * (exactly one type row, checked at commit): `<branch>/<area>/<thing>/<id>.<extension>`.
 */
export interface FileTable extends Audit {
  id: Id;
  file_branch_id: string;
  file_thing_id: string;
  byte_size: number;
}

/** A row giving a file one value (its type, or its original name), unique per file. */
export interface FileRowTable extends Audit {
  id: Id;
  file_id: string;
}

/** The name a file was uploaded with (none: made by the application, such as a PDF it rendered). */
export interface FileOriginalNameTable extends FileRowTable {
  name: string;
}

/**
 * An upload not yet completed: the browser sends its bytes to the quarantine key `<branch>/<area>/upload/<id>`, and
 * `completeUpload` checks them before they become a file. Swept after a day.
 */
export interface UploadTable extends Audit {
  id: Id;
  file_branch_id: string;
  /** The media type the browser declared, which the upload address signs. */
  declared_type: string;
  file_name: string;
  byte_size: number;
}

/** The tables of file-web-library, in the schema its migrations were applied to. */
export interface FileDatabase {
  file_branch: IdentifierTable;
  file_thing: IdentifierTable;
  file: FileTable;
  file_png: FileRowTable;
  file_jpeg: FileRowTable;
  file_gif: FileRowTable;
  file_webp: FileRowTable;
  file_avif: FileRowTable;
  file_svg: FileRowTable;
  file_heic: FileRowTable;
  file_pdf: FileRowTable;
  file_original_name: FileOriginalNameTable;
  upload: UploadTable;
}
