import { auditMigration } from "@sharadox/database-web-library/audit-migration";
import { createMemoryDatabase } from "@sharadox/database-web-library/memory-database";
import { migrate } from "@sharadox/database-web-library/migration";
import { typeCountMigration } from "@sharadox/database-web-library/type-count-migration";
import type { FileDatabase } from "@sharadox/file-web-library/file-database/type";
import { FILE_MIGRATIONS } from "@sharadox/file-web-library/file-migration";
import { createMemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage";
import type { TestFileServer, TestFileServerOptions } from "@sharadox/file-web-library/test-file-server/type";

/**
 * For tests: a file server on Postgres in memory (PGlite) with `FILE_MIGRATIONS` applied to `public`, after the audit
 * and type-count functions (the audit's actor being a table `actor` of its own, set in `public.actor`), and a memory
 * storage. Needs `@electric-sql/pglite` installed (a development dependency is enough).
 *
 * @example
 * const { server, storage, close } = await createTestFileServer({ area: "platform" });
 */
export async function createTestFileServer({
  branch = "test.development",
  area = "test",
  now,
}: TestFileServerOptions = {}): Promise<TestFileServer> {
  const { database, close } = await createMemoryDatabase<FileDatabase>();
  await migrate(database, [
    {
      name: "0000-schema",
      sql: `create table actor (id uuid primary key default uuidv7());
        ${auditMigration({ schema: "public", actorTable: "actor" })}${typeCountMigration("public")}`,
    },
    ...FILE_MIGRATIONS,
  ]);
  const storage = createMemoryFileStorage({ now });
  return { server: { database, fileStorage: storage, branch, area }, storage, close };
}
