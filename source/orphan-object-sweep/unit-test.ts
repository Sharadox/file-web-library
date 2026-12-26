import { expect, test } from "vitest";
import { createMemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage";
import { sweepOrphanObjects } from "@sharadox/file-web-library/orphan-object-sweep";

const DAY = 86_400_000;

test("deletes the objects under a prefix that are a day old or more and that no row knows", async () => {
  let now = 0;
  const storage = createMemoryFileStorage({ now: () => now });
  for (const key of ["p/known", "p/orphan", "q/orphan"]) await storage.put(key, new Uint8Array([1]), "image/png");
  now = DAY - 1;
  await storage.put("p/new", new Uint8Array([1]), "image/png");
  now = DAY;
  const asked: string[][] = [];
  const deleted = await sweepOrphanObjects(storage, {
    prefix: "p/",
    now,
    readKnownKeys: async (keys) => {
      asked.push(keys);
      return new Set(["p/known"]);
    },
  });
  expect(deleted).toBe(1);
  expect(asked).toEqual([["p/known", "p/orphan"]]);
  expect([...storage.objects.keys()].sort()).toEqual(["p/known", "p/new", "q/orphan"]);
});

test("another age when given; nothing old asks nothing", async () => {
  const storage = createMemoryFileStorage({ now: () => 0 });
  await storage.put("p/a", new Uint8Array([1]), "image/png");
  let asked = 0;
  const readKnownKeys = async () => {
    asked += 1;
    return new Set<string>();
  };
  expect(await sweepOrphanObjects(storage, { prefix: "p/", now: 9, maximumAge: 10, readKnownKeys })).toBe(0);
  expect(asked).toBe(0);
  expect(await sweepOrphanObjects(storage, { prefix: "p/", now: 10, maximumAge: 10, readKnownKeys })).toBe(1);
});
