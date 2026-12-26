import type { MemoryFileStorage } from "@sharadox/file-web-library/memory-file-storage/type";

/** The made-up origin of a memory storage's addresses (`.invalid` never resolves). */
const ORIGIN = "https://memory-file-storage.invalid";

/**
 * File storage in memory, for tests and local runs: `objects` shows what is stored and `modified` when; `now` is the
 * clock that stamps them (the real one by default). Its upload and read addresses lead nowhere (`.invalid`): a test
 * plays the browser's upload with `put`.
 *
 * @example
 * const storage = createMemoryFileStorage();
 * await storage.put("development/account/avatar/0193….png", bytes, "image/png");
 */
export function createMemoryFileStorage({ now = Date.now }: { now?: () => number } = {}): MemoryFileStorage {
  const objects: MemoryFileStorage["objects"] = new Map();
  const modified: MemoryFileStorage["modified"] = new Map();
  const put: MemoryFileStorage["put"] = async (key, bytes, contentType) => {
    objects.set(key, { bytes, contentType });
    modified.set(key, new Date(now()));
  };
  return {
    objects,
    modified,
    put,
    get: async (key) => objects.get(key),
    copy: async (from, to, contentType) => {
      const object = objects.get(from);
      if (!object) throw new Error(`${from} is missing`);
      await put(to, object.bytes, contentType);
    },
    remove: async (key) => {
      objects.delete(key);
      modified.delete(key);
    },
    list: async (prefix) =>
      [...objects.keys()]
        .filter((key) => key.startsWith(prefix))
        .sort()
        .map((key) => ({ key, lastModified: modified.get(key)!, byteSize: objects.get(key)!.bytes.length })),
    createUploadAddress: async (key, { contentType, expiresInSeconds }) => ({
      url: `${ORIGIN}/${key}?expires=${now() + expiresInSeconds * 1000}`,
      method: "PUT",
      headers: { "content-type": contentType },
    }),
    createReadAddress: async (key, { expiresInSeconds, downloadName }) =>
      `${ORIGIN}/${key}?${new URLSearchParams({
        expires: String(now() + expiresInSeconds * 1000),
        ...(downloadName ? { download: downloadName } : {}),
      })
        .toString()
        .replaceAll("+", "%20")}`,
  };
}
