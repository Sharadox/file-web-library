import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { uuidList } from "@sharadox/file-web-library/uuid-list";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer()));
afterEach(() => context.close());

test("the texts that are UUIDs, as uuids, for `in`: anything else is left out, never a database error", async () => {
  const { rows } = await sql<{ id: string }>`select id from ${uuidList([
    "0193A1B2-0000-7000-8000-000000000000",
    "x",
    "'); drop table file; --",
  ])} as list (id)`.execute(context.server.database);
  expect(rows).toEqual([{ id: "0193a1b2-0000-7000-8000-000000000000" }]);
});
