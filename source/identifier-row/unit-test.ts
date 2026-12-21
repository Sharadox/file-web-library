import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { identifierRowId } from "@sharadox/file-web-library/identifier-row";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer()));
afterEach(() => context.close());

test("the id of a branch's or a thing's row, added the first time and found again after", async () => {
  const { database } = context.server;
  const first = await identifierRowId(database, "file_branch", "development");
  expect(await identifierRowId(database, "file_branch", "development")).toBe(first);
  expect(await identifierRowId(database, "file_thing", "development")).not.toBe(first);
  const { rows } = await sql<{ last_updated_at: Date | null }>`select last_updated_at from file_branch`.execute(
    database,
  );
  expect(rows).toEqual([{ last_updated_at: null }]);
});
