import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { deleteBranchFiles } from "@sharadox/file-web-library/branch-file-delete";
import { insertFile, readFiles } from "@sharadox/file-web-library/file-record";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { createUpload } from "@sharadox/file-web-library/upload-create";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ branch: "development", area: "platform" })));
afterEach(() => context.close());

const bytes = new Uint8Array([1]);
const onBranch = (branch: string) => ({ ...context.server, branch });

test("deletes a gone branch's files, uploads and objects without rows in its area, then its branch row", async () => {
  const { storage } = context;
  const feature = onBranch("feature.development");
  const files = [
    await insertFile(feature, { thing: "photo", contentType: "image/png", byteSize: 1 }),
    await insertFile(feature, { thing: "quotation", contentType: "application/pdf", byteSize: 1 }),
  ];
  for (const { key } of files) await storage.put(key, bytes, "image/png");
  const upload = await createUpload(feature, { declaredType: "image/png", fileName: "a.png", byteSize: 1 });
  if (!upload.created) throw new Error("no upload");
  await storage.put(`feature.development/platform/upload/${upload.uploadId}`, bytes, "image/png");
  await storage.put("feature.development/platform/photo/left.png", bytes, "image/png");
  const kept = await insertFile(context.server, { thing: "photo", contentType: "image/png", byteSize: 1 });
  await storage.put(kept.key, bytes, "image/png");
  await storage.put("feature.development/account/avatar/x.png", bytes, "image/png");
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toEqual({
    deleted: true,
    files: 2,
    uploads: 1,
    objects: 1,
  });
  expect([...storage.objects.keys()].sort()).toEqual([kept.key, "feature.development/account/avatar/x.png"].sort());
  const { rows } = await sql<{ identifier: string }>`select identifier from file_branch`.execute(
    context.server.database,
  );
  expect(rows).toEqual([{ identifier: "development" }]);
  expect(await readFiles(context.server, { fileIds: [kept.fileId] })).toHaveLength(1);
});

test("a branch with nothing stored is done at once", async () => {
  expect(await deleteBranchFiles(context.server, { branch: "none.development" })).toEqual({
    deleted: true,
    files: 0,
    uploads: 0,
    objects: 0,
  });
});

test("refuses what isn't a branch name, index, development and its own branch", async () => {
  const refuse = (branch: string, server = context.server) => deleteBranchFiles(server, { branch });
  expect(await refuse("../index")).toEqual({ deleted: false, reason: "branch-invalid" });
  expect(await refuse("index")).toEqual({ deleted: false, reason: "branch-protected" });
  expect(await refuse("development")).toEqual({ deleted: false, reason: "branch-protected" });
  expect(await refuse("x.development", onBranch("x.development"))).toEqual({
    deleted: false,
    reason: "branch-protected",
  });
});

test("stops when an object stays, at each step, keeping what is left to try again", async () => {
  const { storage } = context;
  const feature = onBranch("feature.development");
  const file = await insertFile(feature, { thing: "photo", contentType: "image/png", byteSize: 1 });
  await storage.put(file.key, bytes, "image/png");
  const remove = storage.remove;
  storage.remove = async () => undefined;
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toEqual({
    deleted: false,
    reason: "file-storage",
  });
  storage.remove = remove;
  const upload = await createUpload(feature, { declaredType: "image/png", fileName: "a.png", byteSize: 1 });
  if (!upload.created) throw new Error("no upload");
  const uploadObject = `feature.development/platform/upload/${upload.uploadId}`;
  await storage.put(uploadObject, bytes, "image/png");
  storage.remove = async (key) => (key === uploadObject ? undefined : remove(key));
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toEqual({
    deleted: false,
    reason: "file-storage",
  });
  storage.remove = remove;
  await storage.put("feature.development/platform/photo/left.png", bytes, "image/png");
  storage.remove = async (key) => (key.endsWith("left.png") ? undefined : remove(key));
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toEqual({
    deleted: false,
    reason: "file-storage",
  });
  storage.remove = remove;
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toMatchObject({ deleted: true });
});

test("a file another row keeps stops it too", async () => {
  const feature = onBranch("feature.development");
  const file = await insertFile(feature, { thing: "quotation", contentType: "application/pdf", byteSize: 1 });
  await sql`create table quotation_file (id uuid primary key default uuidv7(),
    file_id uuid not null references file (id) on delete restrict)`.execute(context.server.database);
  await sql`insert into quotation_file (file_id) values (${file.fileId})`.execute(context.server.database);
  expect(await deleteBranchFiles(context.server, { branch: "feature.development" })).toEqual({
    deleted: false,
    reason: "file-kept",
  });
});
