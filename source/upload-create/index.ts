import type { Kysely } from "kysely";
import { inTransaction } from "@sharadox/database-web-library/transaction";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { uploadKey } from "@sharadox/file-web-library/file-key";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";
import { FILE_TYPES, IMAGE_FILE_TYPES } from "@sharadox/file-web-library/file-type";
import { identifierRowId } from "@sharadox/file-web-library/identifier-row";
import { UPLOAD_MAXIMUM_BYTES } from "@sharadox/file-web-library/upload-check";
import type { UploadCreate, UploadCreated } from "@sharadox/file-web-library/upload-create/type";

/** How long an upload address works by default: 15 minutes. */
const EXPIRES_IN_SECONDS = 900;

/**
 * Starts a direct upload, for files larger than a server function takes (Vercel's: 4.5 MB): refuses at once what
 * could never pass (no bytes, over the limit, a declared type not allowed, a name too long or not ending in one of
 * its type's extensions), records the upload, and answers a presigned address to its quarantine key
 * (`<branch>/<area>/upload/<id>`) that takes exactly the declared type and size. The browser sends the bytes there
 * itself, then asks for `completeUpload`, which checks them for real; whatever isn't completed is swept after a day
 * (`sweepUploads`). Joins the transaction `server.database` is in, if one.
 *
 * @example
 * const upload = await createUpload(server, { declaredType: file.type, fileName: file.name, byteSize: file.size, types: ["jpeg", "heic"] });
 * if (upload.created) await fetch(upload.address.url, { method: upload.address.method, headers: upload.address.headers, body: file });
 */
export async function createUpload<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  {
    declaredType,
    fileName,
    byteSize,
    types = IMAGE_FILE_TYPES,
    maximumBytes = UPLOAD_MAXIMUM_BYTES,
    maximumPdfBytes = maximumBytes,
    expiresInSeconds = EXPIRES_IN_SECONDS,
    now = Date.now(),
  }: UploadCreate,
): Promise<UploadCreated> {
  const declared = declaredType.split(";")[0]!.trim().toLowerCase();
  const type = FILE_TYPES.find((one) => types.includes(one.identifier) && one.declaredTypes.includes(declared));
  if (byteSize <= 0) return { created: false, reason: "empty" };
  if (!type) return { created: false, reason: "type" };
  if (byteSize > (type.identifier === "pdf" ? maximumPdfBytes : maximumBytes))
    return { created: false, reason: "size" };
  if (fileName.length > 255) return { created: false, reason: "name" };
  const dot = fileName.lastIndexOf(".");
  if (dot < 0 || !type.fileNameExtensions.includes(fileName.slice(dot + 1).toLowerCase()))
    return { created: false, reason: "extension" };
  const database = server.database as unknown as Kysely<FileDatabase>;
  const { id } = await inTransaction(database, async (transaction) => {
    return transaction
      .insertInto("upload")
      .values({
        file_branch_id: await identifierRowId(transaction, "file_branch", server.branch),
        declared_type: declared,
        file_name: fileName,
        byte_size: byteSize,
        created_at: new Date(now),
      })
      .returning("id")
      .executeTakeFirstOrThrow();
  });
  const address = await server.fileStorage.createUploadAddress(
    uploadKey({ branch: server.branch, area: server.area, uploadId: id }),
    { contentType: declared, byteSize, expiresInSeconds },
  );
  return { created: true, uploadId: id, address, expiresAt: new Date(now + expiresInSeconds * 1000) };
}
