import { sql } from "kysely";
import { expect, test } from "vitest";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";

test("a migrated database in memory, a memory storage, a branch and an area", async () => {
  const { server, storage, close } = await createTestFileServer();
  expect(server.branch).toBe("test.development");
  expect(server.area).toBe("test");
  expect(server.fileStorage).toBe(storage);
  const { rows } = await sql<{ count: number }>`select count(*)::int as count from file`.execute(server.database);
  expect(rows[0]!.count).toBe(0);
  await close();
});

test("another branch, area and clock when asked; the audit's actor is a table of its own", async () => {
  const { server, storage, close } = await createTestFileServer({ branch: "index", area: "platform", now: () => 5 });
  expect([server.branch, server.area]).toEqual(["index", "platform"]);
  await storage.put("a", new Uint8Array([1]), "image/png");
  expect(storage.modified.get("a")).toEqual(new Date(5));
  const { rows } = await sql<{ id: string }>`insert into actor default values returning id`.execute(server.database);
  await sql`select set_config('public.actor', ${rows[0]!.id}, false)`.execute(server.database);
  const inserted = await sql<{ created_by: string }>`insert into file_thing (identifier) values ('photo')
    returning created_by`.execute(server.database);
  expect(inserted.rows[0]!.created_by).toBe(rows[0]!.id);
  await close();
});
