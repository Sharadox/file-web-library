import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { removeFiles } from "@sharadox/file-web-library/file-delete";
import { insertFile, readFiles } from "@sharadox/file-web-library/file-record";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer()));
afterEach(() => context.close());

const store = async (thing = "photo") => {
  const file = await insertFile(context.server, { thing, contentType: "image/png", byteSize: 1 });
  await context.storage.put(file.key, new Uint8Array([1]), "image/png");
  return file;
};

test("deletes the objects first, confirmed gone, then the rows with everything that goes with them", async () => {
  const a = await store();
  const b = await store();
  const c = await store();
  expect(await removeFiles(context.server, { fileIds: [a.fileId, b.fileId] })).toEqual({ removed: true, count: 2 });
  expect([...context.storage.objects.keys()]).toEqual([c.key]);
  expect((await readFiles(context.server, { branch: "test.development" })).map(({ fileId }) => fileId)).toEqual([
    c.fileId,
  ]);
  const { rows } = await sql<{ count: number }>`select count(*)::int as count from file_png`.execute(
    context.server.database,
  );
  expect(rows[0]!.count).toBe(1);
});

test("nothing to delete, or ids of no file, is done at once", async () => {
  expect(await removeFiles(context.server, { fileIds: [] })).toEqual({ removed: true, count: 0 });
  expect(await removeFiles(context.server, { fileIds: ["0193a1b2-0000-7000-8000-000000000000", "x"] })).toEqual({
    removed: true,
    count: 0,
  });
});

test("an object still there after deleting it keeps every row, to try again", async () => {
  const a = await store();
  const b = await store();
  context.storage.remove = async () => undefined;
  expect(await removeFiles(context.server, { fileIds: [a.fileId, b.fileId] })).toEqual({
    removed: false,
    reason: "file-storage",
  });
  expect(await readFiles(context.server, { fileIds: [a.fileId, b.fileId] })).toHaveLength(2);
});

test("a file another row keeps (RESTRICT: a document with legal value) deletes nothing at all", async () => {
  const kept = await store("quotation");
  const other = await store();
  await sql`create table quotation_file (id uuid primary key default uuidv7(),
    file_id uuid not null references file (id) on delete restrict)`.execute(context.server.database);
  await sql`insert into quotation_file (file_id) values (${kept.fileId})`.execute(context.server.database);
  expect(await removeFiles(context.server, { fileIds: [other.fileId, kept.fileId] })).toEqual({
    removed: false,
    reason: "file-kept",
  });
  expect(context.storage.objects.size).toBe(2);
  expect(await readFiles(context.server, { fileIds: [other.fileId, kept.fileId] })).toHaveLength(2);
  // A reference without an ON DELETE rule (NO ACTION) keeps it too.
  await sql`create table approval_file (file_id uuid not null references file (id))`.execute(context.server.database);
  await sql`insert into approval_file (file_id) values (${other.fileId})`.execute(context.server.database);
  expect(await removeFiles(context.server, { fileIds: [other.fileId] })).toEqual({
    removed: false,
    reason: "file-kept",
  });
});

test("a storage that fails throws, and every row stays; so does another database error", async () => {
  const a = await store();
  context.storage.remove = () => Promise.reject(new Error("denied"));
  await expect(removeFiles(context.server, { fileIds: [a.fileId] })).rejects.toThrow("denied");
  expect(await readFiles(context.server, { fileIds: [a.fileId] })).toHaveLength(1);
  await sql`create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$;
    create trigger refuse before delete on file for each row execute function refuse()`.execute(
    context.server.database,
  );
  await expect(removeFiles(context.server, { fileIds: [a.fileId] })).rejects.toThrow("refused");
});

test("runs in its own transaction: never inside a caller's", async () => {
  await expect(
    context.server.database
      .transaction()
      .execute((transaction) => removeFiles({ ...context.server, database: transaction }, { fileIds: [] })),
  ).rejects.toThrow("removeFiles runs in its own transaction");
});
