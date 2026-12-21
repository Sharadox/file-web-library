import { expect, test } from "vitest";
import { deleteFileObjects } from "@sharadox/file-web-library/file-object-delete";
import { createMemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage";

test("deletes each object and reads it back: all gone (missing ones too) answers true", async () => {
  const storage = createMemoryFileStorage();
  await storage.put("a", new Uint8Array([1]), "image/png");
  await storage.put("b", new Uint8Array([1]), "image/png");
  expect(await deleteFileObjects(storage, ["a", "b", "none"])).toBe(true);
  expect(storage.objects.size).toBe(0);
  expect(await deleteFileObjects(storage, [])).toBe(true);
});

test("one still there after deleting it stops everything and answers false", async () => {
  const storage = createMemoryFileStorage();
  await storage.put("a", new Uint8Array([1]), "image/png");
  await storage.put("b", new Uint8Array([1]), "image/png");
  await storage.put("c", new Uint8Array([1]), "image/png");
  const remove = storage.remove;
  storage.remove = async (key) => (key === "b" ? undefined : remove(key));
  expect(await deleteFileObjects(storage, ["a", "b", "c"])).toBe(false);
  expect([...storage.objects.keys()]).toEqual(["b", "c"]);
});
