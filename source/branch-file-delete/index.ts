import type { Kysely } from "kysely";
import { isBranchName } from "@sharadox/file-web-library/branch-check";
import type { BranchFileDelete } from "@sharadox/file-web-library/branch-file-delete/type";
import { removeFiles } from "@sharadox/file-web-library/file-delete";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { fileAreaPrefix, uploadKey } from "@sharadox/file-web-library/file-key";
import { deleteFileObjects } from "@sharadox/file-web-library/file-object-delete";
import { readFiles } from "@sharadox/file-web-library/file-record";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";

/** The branches whose files are never deleted this way. */
const PROTECTED_BRANCHES = new Set(["index", "development"]);

/**
 * Deletes everything a deleted git branch stored in the server's area, for the site to call when a branch goes:
 * every file through `removeFiles` (objects first, confirmed gone, then the rows), every upload (its object, then its
 * row), then any object still under `<branch>/<area>/`, confirmed by listing again, and last the branch's row.
 * Another application's objects in the same bucket (another area) are left to it. Refuses anything that isn't a
 * branch name, `index`, `development` and the server's own branch.
 *
 * @example
 * const result = await deleteBranchFiles(server, { branch: "punishment.development" });
 */
export async function deleteBranchFiles<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { branch }: { branch: string },
): Promise<BranchFileDelete> {
  if (!isBranchName(branch)) return { deleted: false, reason: "branch-invalid" };
  if (PROTECTED_BRANCHES.has(branch) || branch === server.branch) return { deleted: false, reason: "branch-protected" };
  const database = server.database as unknown as Kysely<FileDatabase>;
  const files = await readFiles(server, { branch });
  const removal = await removeFiles(server, { fileIds: files.map(({ fileId }) => fileId) });
  if (!removal.removed) return { deleted: false, reason: removal.reason };
  const uploads = await database
    .selectFrom("upload")
    .innerJoin("file_branch", "file_branch.id", "upload.file_branch_id")
    .select("upload.id")
    .where("file_branch.identifier", "=", branch)
    .execute();
  const uploadKeys = uploads.map(({ id }) => uploadKey({ branch, area: server.area, uploadId: id }));
  if (!(await deleteFileObjects(server.fileStorage, uploadKeys))) return { deleted: false, reason: "file-storage" };
  if (uploads.length > 0)
    await database
      .deleteFrom("upload")
      .where(
        "id",
        "in",
        uploads.map(({ id }) => id),
      )
      .execute();
  const prefix = fileAreaPrefix(branch, server.area);
  const left = await server.fileStorage.list(prefix);
  if (
    !(await deleteFileObjects(
      server.fileStorage,
      left.map(({ key }) => key),
    ))
  )
    return { deleted: false, reason: "file-storage" };
  await database.deleteFrom("file_branch").where("identifier", "=", branch).execute();
  return { deleted: true, files: removal.count, uploads: uploads.length, objects: left.length };
}
