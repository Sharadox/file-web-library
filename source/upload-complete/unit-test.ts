import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { readFiles } from "@sharadox/file-web-library/file-record";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { createTestImage } from "@sharadox/file-web-library/test-image";
import { createTestPdf } from "@sharadox/file-web-library/test-pdf";
import { completeUpload } from "@sharadox/file-web-library/upload-complete";
import { createUpload } from "@sharadox/file-web-library/upload-create";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform" })));
afterEach(() => context.close());

const LIMITS = {
  types: ["png", "jpeg", "heic", "pdf"],
  maximumBytes: 25_000_000,
  maximumWidth: 12_000,
  maximumHeight: 12_000,
  maximumPixels: 144_000_000,
} as const;

/** Plays the browser: creates the upload, then puts the bytes at its address's key. */
async function upload(bytes: Uint8Array, declaredType: string, fileName: string, byteSize = bytes.length) {
  const created = await createUpload(context.server, { declaredType, fileName, byteSize, ...LIMITS });
  if (!created.created) throw new Error(created.reason);
  const key = new URL(created.address.url).pathname.slice(1);
  await context.storage.put(key, bytes, declaredType);
  return { uploadId: created.uploadId, key };
}

const uploadRows = async () =>
  (await sql<{ count: number }>`select count(*)::int as count from upload`.execute(context.server.database)).rows[0]!
    .count;

test("checks the uploaded bytes, records the file, copies them to its key and deletes the quarantine copy", async () => {
  const heic = await createTestImage("heic", { width: 4032, height: 3024 });
  const { uploadId, key } = await upload(heic, "image/heic", "IMG_0001.HEIC");
  const linked: string[] = [];
  const done = await completeUpload(context.server, {
    uploadId,
    thing: "item-photo",
    ...LIMITS,
    link: async (_, fileId) => {
      linked.push(fileId);
    },
  });
  if (!done.completed) throw new Error(done.reason);
  expect(done).toEqual({
    completed: true,
    file: {
      fileId: linked[0],
      branch: "test.development",
      thing: "item-photo",
      contentType: "image/heic",
      extension: "heic",
      byteSize: heic.length,
      originalName: "IMG_0001.HEIC",
      createdAt: expect.any(Date),
      key: `test.development/platform/item-photo/${linked[0]}.heic`,
    },
    width: 4032,
    height: 3024,
  });
  expect(context.storage.objects.has(key)).toBe(false);
  expect(context.storage.objects.get(done.file.key)).toEqual({ bytes: heic, contentType: "image/heic" });
  expect(await uploadRows()).toBe(0);
});

test("a PDF has no size in pixels; another name when given", async () => {
  const pdf = createTestPdf();
  const { uploadId } = await upload(pdf, "application/pdf", "scan.pdf");
  const done = await completeUpload(context.server, {
    uploadId,
    thing: "supplier-order-file",
    originalName: "Order 12.pdf",
    ...LIMITS,
  });
  expect(done).toEqual({
    completed: true,
    file: expect.objectContaining({ contentType: "application/pdf", originalName: "Order 12.pdf" }),
  });
});

test("refused bytes are deleted with their upload, and nothing is recorded", async () => {
  const pdf = createTestPdf({ objects: ["<< /S /JavaScript /JS (x) >>"] });
  const { uploadId, key } = await upload(pdf, "application/pdf", "a.pdf");
  expect(await completeUpload(context.server, { uploadId, thing: "a", ...LIMITS })).toEqual({
    completed: false,
    reason: "unsafe",
  });
  expect(context.storage.objects.has(key)).toBe(false);
  expect(await uploadRows()).toBe(0);
  expect(await readFiles(context.server, { branch: "test.development" })).toEqual([]);
  // Checked by default against the images a browser shows.
  const second = await upload(createTestPdf(), "application/pdf", "a.pdf");
  expect(await completeUpload(context.server, { uploadId: second.uploadId, thing: "a" })).toEqual({
    completed: false,
    reason: "type",
  });
});

test("bytes other than announced (more than signed for, or another type) are refused", async () => {
  const png = await createTestImage("png");
  const bigger = await upload(png, "image/png", "a.png", png.length - 1);
  expect(await completeUpload(context.server, { uploadId: bigger.uploadId, thing: "a", ...LIMITS })).toEqual({
    completed: false,
    reason: "size",
  });
  expect(context.storage.objects.has(bigger.key)).toBe(false);
  const jpeg = await createTestImage("jpeg");
  const other = await upload(jpeg, "image/png", "a.png");
  expect(await completeUpload(context.server, { uploadId: other.uploadId, thing: "a", ...LIMITS })).toEqual({
    completed: false,
    reason: "mismatch",
  });
});

test("an upload not found (another branch's, or no id at all), or not uploaded yet, changes nothing", async () => {
  expect(await completeUpload(context.server, { uploadId: "x", thing: "a" })).toEqual({
    completed: false,
    reason: "upload",
  });
  const png = await createTestImage("png");
  const { uploadId, key } = await upload(png, "image/png", "a.png");
  expect(await completeUpload({ ...context.server, branch: "development" }, { uploadId, thing: "a" })).toEqual({
    completed: false,
    reason: "upload",
  });
  context.storage.objects.delete(key);
  expect(await completeUpload(context.server, { uploadId, thing: "a" })).toEqual({
    completed: false,
    reason: "object",
  });
  expect(await uploadRows()).toBe(1);
  await context.storage.put(key, png, "image/png");
  expect(await completeUpload(context.server, { uploadId, thing: "a" })).toMatchObject({ completed: true });
  expect(await completeUpload(context.server, { uploadId, thing: "a" })).toEqual({
    completed: false,
    reason: "upload",
  });
});

test("a copy that fails removes the new file's row again, keeps the upload, and throws", async () => {
  const png = await createTestImage("png");
  const { uploadId, key } = await upload(png, "image/png", "a.png");
  context.storage.copy = () => Promise.reject(new Error("denied"));
  await expect(completeUpload(context.server, { uploadId, thing: "a" })).rejects.toThrow("denied");
  expect(await readFiles(context.server, { branch: "test.development" })).toEqual([]);
  expect(context.storage.objects.has(key)).toBe(true);
  expect(await uploadRows()).toBe(1);
});

test("a link that fails keeps the upload, records nothing, and throws", async () => {
  const png = await createTestImage("png");
  const { uploadId } = await upload(png, "image/png", "a.png");
  await expect(
    completeUpload(context.server, { uploadId, thing: "a", link: () => Promise.reject(new Error("no such item")) }),
  ).rejects.toThrow("no such item");
  expect(await readFiles(context.server, { branch: "test.development" })).toEqual([]);
  expect(await uploadRows()).toBe(1);
});
