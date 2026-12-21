import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { uploadKey } from "@sharadox/file-web-library/file-key";
import { deleteFileObjects } from "@sharadox/file-web-library/file-object-delete";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";

/** How old an upload must be to go: a day (its address works 15 minutes by default). */
const DAY = 86_400_000;

/**
 * Deletes the server's branch's uploads that were never completed, a day old or more: each one's quarantine object
 * first, confirmed gone, then its row (an object still there keeps its row, to try again the next day). Run it
 * daily; answers how many it deleted.
 *
 * @example
 * const deleted = await sweepUploads(server, { now: Date.now() });
 */
export async function sweepUploads<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { now = Date.now() }: { now?: number } = {},
): Promise<number> {
  const database = server.database as unknown as Kysely<FileDatabase>;
  const old = await database
    .selectFrom("upload")
    .innerJoin("file_branch", "file_branch.id", "upload.file_branch_id")
    .select("upload.id")
    .where("file_branch.identifier", "=", server.branch)
    .where("upload.created_at", "<=", new Date(now - DAY))
    .execute();
  let deleted = 0;
  for (const { id } of old) {
    const key = uploadKey({ branch: server.branch, area: server.area, uploadId: id });
    if (!(await deleteFileObjects(server.fileStorage, [key]))) continue;
    await database.deleteFrom("upload").where("id", "=", id).execute();
    deleted += 1;
  }
  return deleted;
}
