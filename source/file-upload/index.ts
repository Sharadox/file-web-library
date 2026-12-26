"use client";
import { sendFile } from "@sharadox/file-web-library/file-send";
import type { FileUpload, FileUploadOptions, UploadActions } from "@sharadox/file-web-library/file-upload/type";

/**
 * Uploads a file from the browser the direct way, in three steps: the server starts the upload (`createUpload`,
 * refusing at once what could never pass), the browser sends the bytes straight to the storage (`sendFile`, with
 * its progress), and the server completes it (`completeUpload`, which checks the bytes for real). Answers the stored
 * file, or why not.
 *
 * @example
 * const result = await uploadFile(file, { createUpload, completeUpload }, { onProgress });
 */
export async function uploadFile(
  file: File,
  actions: UploadActions,
  { send = sendFile, ...options }: FileUploadOptions = {},
): Promise<FileUpload> {
  const created = await actions.createUpload({ declaredType: file.type, fileName: file.name, byteSize: file.size });
  if (!created.created) return { uploaded: false, reason: created.reason };
  if (!(await send(created.address, file, options))) return { uploaded: false, reason: "send" };
  const completed = await actions.completeUpload(created.uploadId);
  return completed.completed ? { uploaded: true, file: completed.file } : { uploaded: false, reason: completed.reason };
}
