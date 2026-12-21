import { sql, type Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { fileKey } from "@sharadox/file-web-library/file-key";
import type { FileFilter, FileRecording, StoredFile } from "@sharadox/file-web-library/file-record/type";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";
import { FILE_TYPES, fileTypeOf } from "@sharadox/file-web-library/file-type";
import { identifierRowId } from "@sharadox/file-web-library/identifier-row";
import { uuidList } from "@sharadox/file-web-library/uuid-list";

/** Runs `work` in the transaction `database` already is, or a new one (Postgres transactions don't nest). */
const inTransaction = <Schema, Result>(
  database: Kysely<Schema>,
  work: (transaction: Kysely<Schema>) => Promise<Result>,
): Promise<Result> => (database.isTransaction ? work(database) : database.transaction().execute(work));

/**
 * Records a file's row before its object is stored (no object is ever left without its row), all at once: its branch
 * and thing (rows of their own, added the first time), its type's row (`file_png`; the type gives the object's
 * extension), its original name, and whatever `link` adds (the application's row that owns it), in one transaction
 * (the caller's, when it is in one). Throws for a media type without a table of its own (`FILE_TYPES`), storing
 * nothing. Answers its id and the object's key.
 *
 * @example
 * const { fileId, key } = await insertFile(server, {
 *   thing: "item-photo",
 *   contentType: check.contentType,
 *   byteSize: bytes.length,
 *   link: (transaction, fileId) => transaction.insertInto("file_item").values({ file_id: fileId, item_id }).execute().then(() => undefined),
 * });
 */
export async function insertFile<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { thing, contentType, byteSize, originalName, link, now = Date.now() }: FileRecording<Schema>,
): Promise<{ fileId: string; key: string }> {
  const type = fileTypeOf(contentType);
  if (!type) throw new Error(`${contentType} is no type of file stored`);
  return inTransaction(server.database as unknown as Kysely<FileDatabase>, async (transaction) => {
    const createdAt = new Date(now);
    const { id } = await transaction
      .insertInto("file")
      .values({
        file_branch_id: await identifierRowId(transaction, "file_branch", server.branch),
        file_thing_id: await identifierRowId(transaction, "file_thing", thing),
        byte_size: byteSize,
        created_at: createdAt,
      })
      .returning("id")
      .executeTakeFirstOrThrow();
    await transaction.insertInto(type.table).values({ file_id: id, created_at: createdAt }).execute();
    if (originalName !== undefined)
      await transaction
        .insertInto("file_original_name")
        .values({ file_id: id, name: originalName, created_at: createdAt })
        .execute();
    await link?.(transaction as unknown as Kysely<Schema>, id);
    return {
      fileId: id,
      key: fileKey({ branch: server.branch, area: server.area, thing, fileId: id, extension: type.extension }),
    };
  });
}

/** An SQL expression for the table of the type a file has. */
const typeOf = sql<string>`case ${sql.join(
  FILE_TYPES.map(
    ({ table }) => sql`when exists (select 1 from ${sql.table(table)} where file_id = file.id) then ${table}`,
  ),
  sql` `,
)} end`;

/**
 * Stored files with their branch, thing, type, original name and object keys, oldest first: by id (ids that aren't
 * UUIDs find nothing), or every one of a branch.
 *
 * @example
 * const [file] = await readFiles(server, { fileIds: [fileId] });
 */
export async function readFiles<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  filter: FileFilter,
): Promise<StoredFile[]> {
  const database = server.database as unknown as Kysely<FileDatabase>;
  if ("fileIds" in filter && filter.fileIds.length === 0) return [];
  let query = database
    .selectFrom("file")
    .innerJoin("file_branch", "file_branch.id", "file.file_branch_id")
    .innerJoin("file_thing", "file_thing.id", "file.file_thing_id")
    .leftJoin("file_original_name", "file_original_name.file_id", "file.id")
    .select([
      "file.id",
      "file_branch.identifier as branch",
      "file_thing.identifier as thing",
      typeOf.as("type"),
      "file.byte_size",
      "file_original_name.name as original_name",
      "file.created_at",
    ]);
  if ("fileIds" in filter) query = query.where("file.id", "in", uuidList(filter.fileIds));
  else query = query.where("file_branch.identifier", "=", filter.branch);
  const rows = await query.orderBy("file.created_at").orderBy("file.id").execute();
  return rows.map((row) => {
    const { contentType, extension } = FILE_TYPES.find(({ table }) => table === row.type)!;
    return {
      fileId: row.id,
      branch: row.branch,
      thing: row.thing,
      contentType,
      extension,
      byteSize: row.byte_size,
      ...(row.original_name === null ? {} : { originalName: row.original_name }),
      createdAt: row.created_at,
      key: fileKey({ branch: row.branch, area: server.area, thing: row.thing, fileId: row.id, extension }),
    };
  });
}
