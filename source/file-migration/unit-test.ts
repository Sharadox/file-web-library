import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { FILE_MIGRATIONS } from "@sharadox/file-web-library/file-migration";
import { FILE_TYPES } from "@sharadox/file-web-library/file-type";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";

let test_: TestFileServer;
beforeEach(async () => {
  test_ = await createTestFileServer();
});
afterEach(() => test_.close());

const run = (text: string) => sql.raw(text).execute(test_.server.database);
const branchAndThing = async () => {
  await run(`insert into file_branch (identifier) values ('development')`);
  await run(`insert into file_thing (identifier) values ('job-file')`);
};
const insertFile = (type = "file_png", id = "0193a1b2-0000-7000-8000-000000000001") =>
  test_.server.database.transaction().execute(async (transaction) => {
    await sql
      .raw(
        `insert into file (id, file_branch_id, file_thing_id, byte_size)
      select '${id}', (select id from file_branch), (select id from file_thing), 3`,
      )
      .execute(transaction);
    await sql.raw(`insert into ${type} (file_id) values ('${id}')`).execute(transaction);
  });

test("one migration, named after the library, whose tables are the file, its type tables, its branch and thing, and uploads", async () => {
  expect(FILE_MIGRATIONS.map(({ name }) => name)).toEqual(["file/0001-file"]);
  const { rows } = await sql<{ table_name: string }>`select table_name from information_schema.tables
    where table_schema = 'public' and table_name like any (array['file%', 'upload']) order by table_name`.execute(
    test_.server.database,
  );
  expect(rows.map(({ table_name }) => table_name)).toEqual(
    [
      "file",
      "file_branch",
      "file_original_name",
      "file_thing",
      "upload",
      ...FILE_TYPES.map(({ table }) => table),
    ].sort(),
  );
});

test("every table has a UUIDv7 id and the audit columns", async () => {
  const { rows } = await sql<{ table_name: string; columns: string[] }>`select table_name,
      array_agg(column_name::text order by column_name) as columns
    from information_schema.columns where table_schema = 'public' and table_name like any (array['file%', 'upload'])
    group by table_name`.execute(test_.server.database);
  for (const { columns } of rows)
    expect(columns).toEqual(
      expect.arrayContaining(["id", "created_at", "created_by", "last_updated_at", "last_updated_by"]),
    );
  await branchAndThing();
  await expect(
    run(`insert into file_branch (id, identifier) values ('0193a1b2-0000-4000-8000-000000000001', 'x')`),
  ).rejects.toThrow(/check/);
});

test("a file has exactly one type, checked at commit (a type can be switched inside one transaction)", async () => {
  await branchAndThing();
  await insertFile();
  await expect(
    test_.server.database.transaction().execute(async (transaction) => {
      await sql
        .raw(
          `insert into file (file_branch_id, file_thing_id, byte_size)
        select (select id from file_branch), (select id from file_thing), 3`,
        )
        .execute(transaction);
    }),
  ).rejects.toThrow("file has 0 type rows (exactly-one)");
  await expect(run(`insert into file_pdf (file_id) select id from file`)).rejects.toThrow("exactly-one");
  await test_.server.database.transaction().execute(async (transaction) => {
    await sql.raw(`delete from file_png`).execute(transaction);
    await sql.raw(`insert into file_pdf (file_id) select id from file`).execute(transaction);
  });
});

test("identifiers are checked (lowercase) and unique; a branch or thing with files can't go", async () => {
  await branchAndThing();
  await expect(run(`insert into file_branch (identifier) values ('development')`)).rejects.toThrow(/unique|duplicate/);
  await expect(run(`insert into file_thing (identifier) values ('job-file')`)).rejects.toThrow(/unique|duplicate/);
  // Lowercase only, so no two differ by case alone.
  await expect(run(`insert into file_branch (identifier) values ('Development')`)).rejects.toThrow(/check/);
  await expect(run(`insert into file_branch (identifier) values ('../index')`)).rejects.toThrow(/check/);
  await expect(run(`insert into file_thing (identifier) values ('Job File')`)).rejects.toThrow(/check/);
  await insertFile();
  await expect(run(`delete from file_branch`)).rejects.toThrow(/foreign key/);
  await expect(run(`delete from file_thing`)).rejects.toThrow(/foreign key/);
  await run(`insert into upload (file_branch_id, declared_type, file_name, byte_size)
    select id, 'image/png', 'a.png', 1 from file_branch`);
  await run(`delete from file`);
  await expect(run(`delete from file_branch`)).rejects.toThrow(/foreign key/);
  await run(`delete from upload`);
  await run(`delete from file_branch`);
});

test("sizes are positive; names and declared types are 1 to 255 characters", async () => {
  await branchAndThing();
  await expect(insertFile("file_png").then(() => run(`update file set byte_size = 0`))).rejects.toThrow(/check/);
  await expect(run(`insert into file_original_name (file_id, name) select id, '' from file`)).rejects.toThrow(/check/);
  await run(`insert into file_original_name (file_id, name) select id, 'a.png' from file`);
  for (const [type, name, size] of [
    ["", "a", 1],
    ["image/png", "x".repeat(256), 1],
    ["image/png", "a", 0],
  ])
    await expect(
      run(`insert into upload (file_branch_id, declared_type, file_name, byte_size)
        select id, '${type}', '${name}', ${size} from file_branch`),
    ).rejects.toThrow(/check/);
});

test("a file's type rows and original name go with it", async () => {
  await branchAndThing();
  await insertFile("file_heic");
  await run(`insert into file_original_name (file_id, name) select id, 'IMG_1.HEIC' from file`);
  await run(`delete from file`);
  const { rows } = await sql<{ count: number }>`select (select count(*) from file_heic)::int
    + (select count(*) from file_original_name)::int as count`.execute(test_.server.database);
  expect(rows[0]!.count).toBe(0);
});
