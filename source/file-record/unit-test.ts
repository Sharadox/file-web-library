import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { insertFile, readFiles } from "@sharadox/file-web-library/file-record";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform" })));
afterEach(() => context.close());

test("a file's row with its branch and thing (rows added the first time), its type row and its original name", async () => {
  const { server } = context;
  const first = await insertFile(server, {
    thing: "item-photo",
    contentType: "image/heic",
    byteSize: 3_000_000,
    originalName: "IMG_0001.HEIC",
    now: Date.UTC(2030, 0, 1),
  });
  expect(first.key).toBe(`test.development/platform/item-photo/${first.fileId}.heic`);
  const second = await insertFile(
    { ...server, branch: "development" },
    { thing: "quotation", contentType: "application/pdf", byteSize: 10 },
  );
  expect(second.key).toBe(`development/platform/quotation/${second.fileId}.pdf`);
  const third = await insertFile(server, { thing: "item-photo", contentType: "image/jpeg", byteSize: 5 });
  expect(await readFiles(server, { fileIds: [first.fileId] })).toEqual([
    {
      fileId: first.fileId,
      branch: "test.development",
      thing: "item-photo",
      contentType: "image/heic",
      extension: "heic",
      byteSize: 3_000_000,
      originalName: "IMG_0001.HEIC",
      createdAt: new Date(Date.UTC(2030, 0, 1)),
      key: first.key,
    },
  ]);
  const [read] = await readFiles(server, { fileIds: [second.fileId] });
  expect(read).not.toHaveProperty("originalName");
  expect(read!.key).toBe(second.key);
  // Oldest first: the first was made in 2030.
  expect((await readFiles(server, { branch: "test.development" })).map(({ fileId }) => fileId)).toEqual([
    third.fileId,
    first.fileId,
  ]);
  expect(await readFiles(server, { fileIds: [] })).toEqual([]);
  const { rows } = await sql<{ count: number }>`select count(*)::int as count from file_thing`.execute(server.database);
  expect(rows[0]!.count).toBe(2);
});

test("links it in the same transaction: a link that fails leaves nothing", async () => {
  const { server } = context;
  await sql`create table file_job (id uuid primary key default uuidv7(), file_id uuid not null unique references file (id), job text not null)`.execute(
    server.database,
  );
  const { fileId } = await insertFile(server, {
    thing: "job-file",
    contentType: "image/png",
    byteSize: 3,
    link: (transaction, id) =>
      sql`insert into file_job (file_id, job) values (${id}, 'a')`.execute(transaction).then(() => undefined),
  });
  const { rows } = await sql<{ file_id: string }>`select file_id from file_job`.execute(server.database);
  expect(rows).toEqual([{ file_id: fileId }]);
  await expect(
    insertFile(server, {
      thing: "job-file",
      contentType: "image/png",
      byteSize: 3,
      link: () => Promise.reject(new Error("no such job")),
    }),
  ).rejects.toThrow("no such job");
  expect(await readFiles(server, { branch: "test.development" })).toHaveLength(1);
});

test("joins a transaction already open", async () => {
  const { server } = context;
  await expect(
    server.database.transaction().execute(async (transaction) => {
      await insertFile({ ...server, database: transaction }, { thing: "a", contentType: "image/png", byteSize: 1 });
      throw new Error("rolled back");
    }),
  ).rejects.toThrow("rolled back");
  expect(await readFiles(server, { branch: "test.development" })).toEqual([]);
});

test("refuses a type it doesn't store and a thing or branch that isn't an identifier, storing nothing", async () => {
  const { server } = context;
  await expect(insertFile(server, { thing: "a", contentType: "text/html", byteSize: 1 })).rejects.toThrow(
    "text/html is no type of file stored",
  );
  await expect(insertFile(server, { thing: "A B", contentType: "image/png", byteSize: 1 })).rejects.toThrow(/check/);
  await expect(
    insertFile({ ...server, branch: "../x" }, { thing: "a", contentType: "image/png", byteSize: 1 }),
  ).rejects.toThrow(/check/);
  expect(await readFiles(server, { branch: "test.development" })).toEqual([]);
});

test("ids that aren't UUIDs find nothing (never a database error)", async () => {
  const { server } = context;
  const { fileId } = await insertFile(server, { thing: "a", contentType: "image/png", byteSize: 1 });
  expect((await readFiles(server, { fileIds: ["x", fileId, "../a"] })).map((file) => file.fileId)).toEqual([fileId]);
});
