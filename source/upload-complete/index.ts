import type { Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { removeFiles } from "@sharadox/file-web-library/file-delete";
import { uploadKey } from "@sharadox/file-web-library/file-key";
import { insertFile, readFiles } from "@sharadox/file-web-library/file-record";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";
import { checkUpload } from "@sharadox/file-web-library/upload-check";
import type { UploadComplete, UploadCompleted } from "@sharadox/file-web-library/upload-complete/type";
import { uuidList } from "@sharadox/file-web-library/uuid-list";

/**
 * Completes a direct upload (`createUpload`) once the browser has sent its bytes: reads them from the quarantine key
 * (no more bytes than announced), checks them with `checkUpload` against the declared type and name, then records
 * the file (its row first, linked by `link` in the same transaction), copies the bytes to its key, and deletes the
 * quarantine copy and the upload. Refused bytes are deleted with their upload. A copy that fails removes the new
 * row again and throws, keeping the upload to try again.
 *
 * @example
 * const done = await completeUpload(server, { uploadId, thing: "item-photo", types: ["jpeg", "heic"], maximumBytes: 25_000_000 });
 * if (!done.completed) return refuse(done.reason);
 */
export async function completeUpload<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { uploadId, thing, originalName, link, now, ...limits }: UploadComplete<Schema>,
): Promise<UploadCompleted> {
  const database = server.database as unknown as Kysely<FileDatabase>;
  const upload = await database
    .selectFrom("upload")
    .innerJoin("file_branch", "file_branch.id", "upload.file_branch_id")
    .select(["upload.id", "upload.declared_type", "upload.file_name", "upload.byte_size"])
    .where("upload.id", "in", uuidList([uploadId]))
    .where("file_branch.identifier", "=", server.branch)
    .executeTakeFirst();
  if (!upload) return { completed: false, reason: "upload" };
  const quarantine = uploadKey({ branch: server.branch, area: server.area, uploadId: upload.id });
  const discard = async () => {
    await server.fileStorage.remove(quarantine);
    await database.deleteFrom("upload").where("id", "=", upload.id).execute();
  };
  const listed = (await server.fileStorage.list(quarantine)).find(({ key }) => key === quarantine);
  if (!listed) return { completed: false, reason: "object" };
  if (listed.byteSize > upload.byte_size) {
    await discard();
    return { completed: false, reason: "size" };
  }
  const { bytes } = (await server.fileStorage.get(quarantine))!;
  const check = await checkUpload(bytes, { declaredType: upload.declared_type, fileName: upload.file_name, ...limits });
  if (!check.accepted) {
    await discard();
    return { completed: false, reason: check.reason };
  }
  const { fileId, key } = await insertFile(server, {
    thing,
    contentType: check.contentType,
    byteSize: bytes.length,
    originalName: originalName ?? upload.file_name,
    link,
    now,
  });
  try {
    await server.fileStorage.copy(quarantine, key, check.contentType);
  } catch (error) {
    await removeFiles(server, { fileIds: [fileId] });
    throw error;
  }
  await discard();
  const [file] = await readFiles(server, { fileIds: [fileId] });
  return {
    completed: true,
    file: file!,
    ...("width" in check ? { width: check.width, height: check.height } : {}),
  };
}
