"use client";
import type { UploadAddress } from "@sharadox/file-web-library/file-storage/type";
import type { FileSendOptions } from "@sharadox/file-web-library/file-send/type";

/**
 * Sends a file from the browser straight to its upload address (a presigned PUT, past the server's request size
 * limit), with its headers exactly as given, telling how far it has come (`XMLHttpRequest`: `fetch` can't tell an
 * upload's progress). True once the storage took it; false when it refused it, the network failed, or `signal`
 * stopped it.
 *
 * @example
 * const sent = await sendFile(upload.address, file, { onProgress: (loaded, total) => setShare(loaded / total) });
 */
export function sendFile(
  address: UploadAddress,
  file: Blob,
  { onProgress, signal }: FileSendOptions = {},
): Promise<boolean> {
  if (signal?.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    const request = new XMLHttpRequest();
    request.open(address.method, address.url);
    for (const [name, value] of Object.entries(address.headers)) request.setRequestHeader(name, value);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded, event.total);
    };
    request.onload = () => resolve(request.status >= 200 && request.status < 300);
    request.onerror = () => resolve(false);
    request.onabort = () => resolve(false);
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    request.send(file);
  });
}
