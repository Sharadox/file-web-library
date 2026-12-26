import { expect, test } from "vitest";
import { createMemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage";

test("keeps objects in memory: put, get, remove (a missing object is no error)", async () => {
  const storage = createMemoryFileStorage();
  await storage.put("a/b.png", new Uint8Array([1]), "image/png");
  expect(storage.objects.get("a/b.png")).toEqual({ bytes: new Uint8Array([1]), contentType: "image/png" });
  expect(await storage.get("a/b.png")).toEqual({ bytes: new Uint8Array([1]), contentType: "image/png" });
  await storage.remove("a/b.png");
  await storage.remove("a/b.png");
  expect(await storage.get("a/b.png")).toBeUndefined();
});

test("lists the objects under a prefix with when they were stored, by key", async () => {
  let now = 1_000;
  const storage = createMemoryFileStorage({ now: () => now });
  await storage.put("x.development/account/avatar/b.png", new Uint8Array([1]), "image/png");
  now = 2_000;
  await storage.put("x.development/account/avatar/a.png", new Uint8Array([1]), "image/png");
  await storage.put("x.developmentx/a.png", new Uint8Array([1]), "image/png");
  await storage.put("development/a.png", new Uint8Array([1]), "image/png");
  expect(await storage.list("x.development/")).toEqual([
    { key: "x.development/account/avatar/a.png", lastModified: new Date(2_000), byteSize: 1 },
    { key: "x.development/account/avatar/b.png", lastModified: new Date(1_000), byteSize: 1 },
  ]);
  storage.modified.set("development/a.png", new Date(5));
  expect(await storage.list("development/")).toEqual([
    { key: "development/a.png", lastModified: new Date(5), byteSize: 1 },
  ]);
  await storage.remove("development/a.png");
  expect(await storage.list("development/")).toEqual([]);
  expect(storage.modified.has("development/a.png")).toBe(false);
});

test("stamps objects with the real time by default", async () => {
  const storage = createMemoryFileStorage();
  const before = Date.now();
  await storage.put("a.png", new Uint8Array([1]), "image/png");
  expect(storage.modified.get("a.png")!.getTime()).toBeGreaterThanOrEqual(before);
});

test("copies an object to another key with the type given, stamped now; a missing one throws", async () => {
  let now = 1_000;
  const storage = createMemoryFileStorage({ now: () => now });
  await storage.put("a/upload/1", new Uint8Array([1, 2]), "image/jpeg");
  now = 2_000;
  await storage.copy("a/upload/1", "a/photo/1.heic", "image/heic");
  expect(storage.objects.get("a/photo/1.heic")).toEqual({ bytes: new Uint8Array([1, 2]), contentType: "image/heic" });
  expect(storage.modified.get("a/photo/1.heic")).toEqual(new Date(2_000));
  expect(storage.objects.has("a/upload/1")).toBe(true);
  await expect(storage.copy("a/none", "a/b", "image/png")).rejects.toThrow("a/none is missing");
});

test("addresses to upload to and to read from, which tests follow with put and get", async () => {
  const storage = createMemoryFileStorage({ now: () => 1_000 });
  expect(
    await storage.createUploadAddress("a/upload/1", { contentType: "image/jpeg", byteSize: 2, expiresInSeconds: 60 }),
  ).toEqual({
    url: "https://memory-file-storage.invalid/a/upload/1?expires=61000",
    method: "PUT",
    headers: { "content-type": "image/jpeg" },
  });
  expect(await storage.createReadAddress("a/b.pdf", { expiresInSeconds: 30, downloadName: "Order 1.pdf" })).toBe(
    "https://memory-file-storage.invalid/a/b.pdf?expires=31000&download=Order%201.pdf",
  );
  expect(await storage.createReadAddress("a/b.png", { expiresInSeconds: 30 })).toBe(
    "https://memory-file-storage.invalid/a/b.png?expires=31000",
  );
});
