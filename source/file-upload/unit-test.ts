import { expect, test, vi } from "vitest";
import { uploadFile } from "@sharadox/file-web-library/file-upload";
import type { StoredFile } from "@sharadox/file-web-library/file-record/type";

const file = new File(["abc"], "IMG_1.HEIC", { type: "image/heic" });
const address = { url: "https://bucket.invalid/k", method: "PUT" as const, headers: {} };
const stored = { fileId: "f", key: "k" } as StoredFile;

test("starts the upload, sends the bytes to its address, then completes it", async () => {
  const createUpload = vi.fn(async () => ({ created: true as const, uploadId: "u", address, expiresAt: new Date(0) }));
  const completeUpload = vi.fn(async () => ({ completed: true as const, file: stored }));
  const send = vi.fn(
    async (
      _address: unknown,
      _file: File,
      { onProgress }: { onProgress?: (loaded: number, total: number) => void },
    ) => {
      onProgress?.(3, 3);
      return true;
    },
  );
  const progress = vi.fn();
  expect(await uploadFile(file, { createUpload, completeUpload }, { onProgress: progress, send })).toEqual({
    uploaded: true,
    file: stored,
  });
  expect(createUpload).toHaveBeenCalledWith({ declaredType: "image/heic", fileName: "IMG_1.HEIC", byteSize: 3 });
  expect(send).toHaveBeenCalledWith(address, file, expect.objectContaining({ onProgress: progress }));
  expect(completeUpload).toHaveBeenCalledWith("u");
  expect(progress).toHaveBeenCalledWith(3, 3);
});

test("why not: refused before, not sent, or refused after", async () => {
  const created = async () => ({ created: true as const, uploadId: "u", address, expiresAt: new Date(0) });
  const completed = async () => ({ completed: true as const, file: stored });
  expect(
    await uploadFile(file, {
      createUpload: async () => ({ created: false as const, reason: "size" as const }),
      completeUpload: completed,
    }),
  ).toEqual({ uploaded: false, reason: "size" });
  expect(
    await uploadFile(file, { createUpload: created, completeUpload: completed }, { send: async () => false }),
  ).toEqual({
    uploaded: false,
    reason: "send",
  });
  expect(
    await uploadFile(
      file,
      { createUpload: created, completeUpload: async () => ({ completed: false as const, reason: "unsafe" as const }) },
      { send: async () => true },
    ),
  ).toEqual({ uploaded: false, reason: "unsafe" });
});
