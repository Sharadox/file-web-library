import { sql, type Kysely } from "kysely";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";

/**
 * The id of a branch's or a thing's row by its identifier, added the first time it is used (never changed after).
 * The table checks the identifier (a branch name, or a kebab-case thing).
 *
 * @example
 * const branchId = await identifierRowId(database, "file_branch", "development");
 */
export async function identifierRowId(
  database: Kysely<FileDatabase>,
  table: "file_branch" | "file_thing",
  identifier: string,
): Promise<string> {
  await sql`insert into ${sql.table(table)} (identifier) values (${identifier})
    on conflict ((lower(identifier))) do nothing`.execute(database);
  return (
    await database
      .selectFrom(table)
      .select("id")
      .where(sql<boolean>`lower(identifier) = lower(${identifier})`)
      .executeTakeFirstOrThrow()
  ).id;
}
