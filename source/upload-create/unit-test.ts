import { sql } from "kysely";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";
import { createUpload } from "@sharadox/file-web-library/upload-create";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform", now: () => 1_000 })));
afterEach(() => context.close());

const PHOTOS = { types: ["jpeg", "heic", "pdf"], maximumBytes: 25_000_000, maximumPdfBytes: 20_000_000 } as const;

test("records the upload and answers the address its bytes go to, at its quarantine key, for 15 minutes", async () => {
  const upload = await createUpload(context.server, {
    declaredType: "Image/HEIF; x=1",
    fileName: "IMG_0001.HEIC",
    byteSize: 24_000_000,
    ...PHOTOS,
    now: 1_000,
  });
  if (!upload.created) throw new Error("refused");
  expect(upload).toEqual({
    created: true,
    uploadId: expect.stringMatching(/^[0-9a-f-]{36}$/),
    address: {
      url: `https://memory-file-storage.invalid/test.development/platform/upload/${upload.uploadId}?expires=901000`,
      method: "PUT",
      headers: { "content-type": "image/heif" },
    },
    expiresAt: new Date(901_000),
  });
  const { rows } = await sql<Record<string, unknown>>`select declared_type, file_name, byte_size, created_at,
    (select identifier from file_branch where id = upload.file_branch_id) as branch from upload`.execute(
    context.server.database,
  );
  expect(rows).toEqual([
    {
      declared_type: "image/heif",
      file_name: "IMG_0001.HEIC",
      byte_size: 24_000_000,
      created_at: new Date(1_000),
      branch: "test.development",
    },
  ]);
});

test("another lifetime when asked; by default the images a browser shows, 5 MiB at most", async () => {
  const upload = await createUpload(context.server, {
    declaredType: "image/png",
    fileName: "a.png",
    byteSize: 5 * 1024 * 1024,
    expiresInSeconds: 60,
  });
  expect(upload).toMatchObject({ created: true });
  expect(
    await createUpload(context.server, { declaredType: "image/png", fileName: "a.png", byteSize: 5 * 1024 * 1024 + 1 }),
  ).toEqual({ created: false, reason: "size" });
  expect(await createUpload(context.server, { declaredType: "image/heic", fileName: "a.heic", byteSize: 1 })).toEqual({
    created: false,
    reason: "type",
  });
});

test("refuses at once what could never pass: no bytes, too many, a type not allowed, a name not of its type or too long", async () => {
  const refuse = async (declaredType: string, fileName: string, byteSize: number, reason: string) =>
    expect(await createUpload(context.server, { declaredType, fileName, byteSize, ...PHOTOS })).toEqual({
      created: false,
      reason,
    });
  await refuse("image/jpeg", "a.jpg", 0, "empty");
  await refuse("image/jpeg", "a.jpg", 25_000_001, "size");
  await refuse("application/pdf", "a.pdf", 20_000_001, "size");
  await refuse("image/png", "a.png", 1, "type");
  await refuse("text/html", "a.html", 1, "type");
  await refuse("image/jpeg", "a.png", 1, "extension");
  await refuse("image/jpeg", "jpg", 1, "extension");
  await refuse("image/jpeg", "", 1, "extension");
  await refuse("image/jpeg", `${"x".repeat(252)}.jpg`, 1, "name");
  const { rows } = await sql<{ count: number }>`select count(*)::int as count from upload`.execute(
    context.server.database,
  );
  expect(rows[0]!.count).toBe(0);
});

test("joins a transaction already open, so an application's operation can start an upload in its own", async () => {
  const { server } = context;
  await expect(
    server.database.transaction().execute(async (transaction) => {
      const upload = await createUpload(
        { ...server, database: transaction },
        { declaredType: "image/jpeg", fileName: "a.jpg", byteSize: 10, ...PHOTOS },
      );
      expect(upload.created).toBe(true);
      throw new Error("rolled back");
    }),
  ).rejects.toThrow("rolled back");
  const { rows } = await sql`select id from upload`.execute(server.database);
  expect(rows).toEqual([]);
});
