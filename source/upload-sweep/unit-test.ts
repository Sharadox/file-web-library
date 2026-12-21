import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { createUpload } from "@sharadox/file-web-library/upload-create";
import { sweepUploads } from "@sharadox/file-web-library/upload-sweep";

const DAY = 86_400_000;
let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform" })));
afterEach(() => context.close());

const start = async (server = context.server, now = 0) => {
  const created = await createUpload(server, { declaredType: "image/png", fileName: "a.png", byteSize: 1, now });
  if (!created.created) throw new Error(created.reason);
  const key = new URL(created.address.url).pathname.slice(1);
  await context.storage.put(key, new Uint8Array([1]), "image/png");
  return key;
};
const count = async () =>
  (await sql<{ count: number }>`select count(*)::int as count from upload`.execute(context.server.database)).rows[0]!
    .count;

test("deletes its branch's uploads a day old or more: the object first, then the row", async () => {
  const old = await start();
  const recent = await start(context.server, 1);
  const other = await start({ ...context.server, branch: "development" });
  expect(await sweepUploads(context.server, { now: DAY })).toBe(1);
  expect([...context.storage.objects.keys()].sort()).toEqual([other, recent].sort());
  expect(old).not.toBe(recent);
  expect(await count()).toBe(2);
  expect(await sweepUploads(context.server)).toBe(1);
  expect(await count()).toBe(1);
});

test("an object still there keeps its row, to try again the next day", async () => {
  await start();
  context.storage.remove = async () => undefined;
  expect(await sweepUploads(context.server, { now: DAY })).toBe(0);
  expect(await count()).toBe(1);
});
