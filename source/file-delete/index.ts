import { databaseErrorCode } from "@sharadox/database-web-library/database-error-code";
import type { FileDelete } from "@sharadox/file-web-library/file-delete/type";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { deleteFileObjects } from "@sharadox/file-web-library/file-object-delete";
import { readFiles } from "@sharadox/file-web-library/file-record";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";

/** Thrown inside the transaction to undo it when an object stays. */
class ObjectKept extends Error {}

/** Postgres's codes for a row another row still refers to: `ON DELETE RESTRICT`, and `NO ACTION` (the default). */
const KEPT_CODES = new Set(["23001", "23503"]);

/**
 * Removes files the only safe way, in its own transaction: first their rows are deleted (with their type rows, their
 * original names and every row that goes with them), so a row that must keep a file (`RESTRICT`) stops everything
 * before any object goes (`file-kept`); then each object, confirmed gone (read back after deleting it); one still
 * there undoes the transaction (`file-storage`), so every row stays to try again. Only then is it committed. A
 * storage that fails throws, and the rows stay too. Every deletion of files goes through here.
 *
 * @example
 * const removal = await removeFiles(server, { fileIds: [photo.fileId] });
 * if (!removal.removed) return { reason: removal.reason };
 */
export async function removeFiles<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { fileIds }: { fileIds: readonly string[] },
): Promise<FileDelete> {
  if (server.database.isTransaction) throw new Error("removeFiles runs in its own transaction, not inside another");
  if (fileIds.length === 0) return { removed: true, count: 0 };
  try {
    return await server.database.transaction().execute(async (transaction) => {
      const files = await readFiles({ ...server, database: transaction }, { fileIds });
      if (files.length === 0) return { removed: true, count: 0 };
      await (transaction as unknown as FileServer["database"])
        .deleteFrom("file")
        .where(
          "id",
          "in",
          files.map(({ fileId }) => fileId),
        )
        .execute();
      if (
        !(await deleteFileObjects(
          server.fileStorage,
          files.map(({ key }) => key),
        ))
      )
        throw new ObjectKept();
      return { removed: true, count: files.length };
    });
  } catch (error) {
    if (error instanceof ObjectKept) return { removed: false, reason: "file-storage" };
    const code = databaseErrorCode(error);
    if (code !== undefined && KEPT_CODES.has(code)) return { removed: false, reason: "file-kept" };
    throw error;
  }
}
