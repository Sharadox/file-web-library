import { afterEach, beforeEach, expect, test } from "vitest";
import { insertFile } from "@sharadox/file-web-library/file-record";
import { sweepOrphanFiles } from "@sharadox/file-web-library/file-sweep";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { createUpload } from "@sharadox/file-web-library/upload-create";

const DAY = 86_400_000;
let now = 0;
let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform", now: () => now })));
afterEach(() => context.close());

test("deletes the day-old objects of its own branch and area that no file or upload row knows", async () => {
  const { server, storage } = context;
  const bytes = new Uint8Array([1]);
  const file = await insertFile(server, { thing: "photo", contentType: "image/png", byteSize: 1 });
  await storage.put(file.key, bytes, "image/png");
  const upload = await createUpload(server, { declaredType: "image/png", fileName: "a.png", byteSize: 1 });
  if (!upload.created) throw new Error("no upload");
  await storage.put(`test.development/platform/upload/${upload.uploadId}`, bytes, "image/png");
  const orphans = [
    `test.development/platform/photo/${file.fileId}.jpg`,
    "test.development/platform/photo/0193a1b2-0000-7000-8000-000000000000.png",
    "test.development/platform/photo/not-an-id.png",
    "test.development/platform/upload/0193a1b2-0000-7000-8000-000000000000",
  ];
  for (const key of orphans) await storage.put(key, bytes, "image/png");
  const others = ["test.development/account/avatar/x.png", "development/platform/photo/x.png"];
  for (const key of others) await storage.put(key, bytes, "image/png");
  now = DAY - 1;
  await storage.put("test.development/platform/photo/new.png", bytes, "image/png");
  expect(await sweepOrphanFiles(server, { now: DAY })).toBe(4);
  expect([...storage.objects.keys()].sort()).toEqual(
    [
      file.key,
      `test.development/platform/upload/${upload.uploadId}`,
      ...others,
      "test.development/platform/photo/new.png",
    ].sort(),
  );
  expect(await sweepOrphanFiles(server)).toBe(1);
});
