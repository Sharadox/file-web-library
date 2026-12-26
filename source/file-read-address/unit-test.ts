import { afterEach, beforeEach, expect, test } from "vitest";
import { createFileReadAddress } from "@sharadox/file-web-library/file-read-address";
import { insertFile } from "@sharadox/file-web-library/file-record";
import { createTestFileServer } from "@sharadox/file-web-library/test-file-server";
import type { TestFileServer } from "@sharadox/file-web-library/test-file-server/type";

let context: TestFileServer;
beforeEach(async () => (context = await createTestFileServer({ area: "platform", now: () => 0 })));
afterEach(() => context.close());

test("a short-lived address to show a file, or to download it under its original name", async () => {
  const { fileId, key } = await insertFile(context.server, {
    thing: "supplier-order-file",
    contentType: "application/pdf",
    byteSize: 1,
    originalName: "Order 12.pdf",
  });
  expect(await createFileReadAddress(context.server, { fileId })).toBe(
    `https://memory-file-storage.invalid/${key}?expires=300000`,
  );
  expect(await createFileReadAddress(context.server, { fileId, expiresInSeconds: 60, download: true })).toBe(
    `https://memory-file-storage.invalid/${key}?expires=60000&download=Order%2012.pdf`,
  );
});

test("a file without an original name downloads as its thing and extension; no file, no address", async () => {
  const { fileId, key } = await insertFile(context.server, {
    thing: "quotation",
    contentType: "application/pdf",
    byteSize: 1,
  });
  expect(await createFileReadAddress(context.server, { fileId, download: true })).toBe(
    `https://memory-file-storage.invalid/${key}?expires=300000&download=quotation.pdf`,
  );
  expect(await createFileReadAddress(context.server, { fileId: "x" })).toBeUndefined();
});
