import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import type { FileReadAddress } from "@sharadox/file-web-library/file-read-address/type";
import { readFiles } from "@sharadox/file-web-library/file-record";
import type { FileServer } from "@sharadox/file-web-library/file-server/type";

/** How long a read address works by default: five minutes. */
const EXPIRES_IN_SECONDS = 300;

/**
 * A short-lived address to show a file (a preview Next.js images make, a PDF in the browser) or download it under
 * its original name, from the storage itself (a presigned GET), once the caller has checked that the person may
 * read what the file belongs to; undefined when there is no such file.
 *
 * @example
 * const url = await createFileReadAddress(server, { fileId, download: true });
 * if (url) return Response.redirect(url, 307);
 */
export async function createFileReadAddress<Schema extends FileDatabase>(
  server: FileServer<Schema>,
  { fileId, expiresInSeconds = EXPIRES_IN_SECONDS, download = false }: FileReadAddress,
): Promise<string | undefined> {
  const [file] = await readFiles(server, { fileIds: [fileId] });
  if (!file) return undefined;
  return server.fileStorage.createReadAddress(file.key, {
    expiresInSeconds,
    ...(download ? { downloadName: file.originalName ?? `${file.thing}.${file.extension}` } : {}),
  });
}
