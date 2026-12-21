import { createTypeCheck } from "@sharadox/database-web-library/type-check-create";
import { createTypeTable } from "@sharadox/database-web-library/type-table-create";
import type { Migration } from "@sharadox/database-web-library/migration/type";
import { FILE_TYPES } from "@sharadox/file-web-library/file-type";

/** A UUIDv7 primary key. */
const ID = "id uuid primary key default uuidv7() check (uuid_extract_version(id) = 7)";

/** A table of rows named by an identifier matching `pattern`, unique without regard to case. */
const identifierTable = (table: string, pattern: string) => `
      create table ${table} (
        ${ID},
        identifier text not null check (identifier ~ '${pattern}' and length(identifier) <= 100)
      );
      create unique index ${table}_identifier_key on ${table} (lower(identifier));
      select audit_columns('${table}');`;

/**
 * The migrations of file-web-library's tables, forward only (never edit one once applied; add the next), to apply
 * with database-web-library's `migrate` into the application's schema, after the schema's audit and type-count
 * functions (`auditMigration`, `typeCountMigration`). Their SQL names no schema: the search path picks it.
 *
 * - `file_branch` and `file_thing`: the branches (`development`) and things (`job-file`) files are stored under,
 *   rows added the first time one is used, by identifier unique without regard to case; `RESTRICT`: a branch or a
 *   thing stays while a file or an upload is under it.
 * - `file`: its branch, its thing and its size; exactly one type row (`file_png` … `file_pdf`, checked at commit).
 * - `file_original_name`: the name it was uploaded with, when it was uploaded.
 * - `upload`: an upload not yet completed (its declared type, file name and size).
 *
 * @example
 * await migrate(database, [schemaMigration, ...FILE_MIGRATIONS, ...partyMigrations], { table: "platform_migration" });
 */
export const FILE_MIGRATIONS: readonly Migration[] = [
  {
    name: "file/0001-file",
    sql: `${identifierTable("file_branch", "^[a-z0-9]+([.-][a-z0-9]+)*$")}${identifierTable("file_thing", "^[a-z0-9]+(-[a-z0-9]+)*$")}
      create table file (
        ${ID},
        file_branch_id uuid not null references file_branch (id) on delete restrict,
        file_thing_id uuid not null references file_thing (id) on delete restrict,
        byte_size integer not null check (byte_size > 0)
      );
      create index file_file_branch_id_index on file (file_branch_id);
      create index file_file_thing_id_index on file (file_thing_id);
      select audit_columns('file');${FILE_TYPES.map(({ table }) => createTypeTable(table, "file")).join("")}${createTypeCheck(
        "file",
        FILE_TYPES.map(({ table }) => table),
        "exactly-one",
        { column: "file_id" },
      )}
      create table file_original_name (
        ${ID},
        file_id uuid not null unique references file (id) on delete cascade,
        name text not null check (length(name) between 1 and 255)
      );
      select audit_columns('file_original_name');
      create table upload (
        ${ID},
        file_branch_id uuid not null references file_branch (id) on delete restrict,
        declared_type text not null check (length(declared_type) between 1 and 255),
        file_name text not null check (length(file_name) between 1 and 255),
        byte_size integer not null check (byte_size > 0)
      );
      create index upload_file_branch_id_index on upload (file_branch_id);
      select audit_columns('upload');
`,
  },
];
