import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { fileAreaPrefix, uploadKey } from "@sharadox/file-web-library/file-key";
import { readFiles } from "@sharadox/file-web-library/file-record";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";
import { sweepOrphanObjects } from "@sharadox/file-web-library/orphan-object-sweep";
import { uuidList } from "@sharadox/file-web-library/uuid-list";

/** The id an object key ends with (`…/<id>.<extension>` or `…/upload/<id>`). */
const idOf = (key: string) => key.slice(key.lastIndexOf("/") + 1).split(".")[0]!;

/**
 * Deletes the objects under the server's own branch and area (`<branch>/<area>/`) that no `file` or `upload` row
 * knows and that are older than a day: what an upload left behind when saving its row failed. An object whose key
 * isn't exactly the one its row derives (`fileKey`, `uploadKey`) has no row either. Another application's objects in
 * the same bucket (another area) are never touched. Run it daily; answers how many it deleted.
 *
 * @example
 * const deleted = await sweepOrphanFiles(server, { now: Date.now() });
 */
export async function sweepOrphanFiles<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { now = Date.now() }: { now?: number } = {},
): Promise<number> {
  const database = server.database as unknown as Kysely<FileDatabase>;
  return sweepOrphanObjects(server.fileStorage, {
    prefix: fileAreaPrefix(server.branch, server.area),
    now,
    readKnownKeys: async (keys) => {
      const ids = keys.map(idOf);
      const files = await readFiles(server, { fileIds: ids });
      const uploads = await database
        .selectFrom("upload")
        .innerJoin("file_branch", "file_branch.id", "upload.file_branch_id")
        .select("upload.id")
        .where("upload.id", "in", uuidList(ids))
        .where("file_branch.identifier", "=", server.branch)
        .execute();
      return new Set([
        ...files.map(({ key }) => key),
        ...uploads.map(({ id }) => uploadKey({ branch: server.branch, area: server.area, uploadId: id })),
      ]);
    },
  });
}
