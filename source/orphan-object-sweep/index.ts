import type { FileStorage } from "@sharadox/file-web-library/file-storage/type";
import type { OrphanObjectSweep } from "@sharadox/file-web-library/orphan-object-sweep/type";

/** How old an object without a row must be before it goes by default: a day. */
const DAY = 86_400_000;

/**
 * Deletes the objects under `prefix` that are at least `maximumAge` old and whose key no row knows
 * (`readKnownKeys`): what an upload left behind when saving its row failed. Answers how many it deleted.
 *
 * @example
 * const deleted = await sweepOrphanObjects(storage, { prefix: "development/platform/", now: Date.now(), readKnownKeys });
 */
export async function sweepOrphanObjects(
  fileStorage: FileStorage,
  { prefix, now, maximumAge = DAY, readKnownKeys }: OrphanObjectSweep,
): Promise<number> {
  const old = (await fileStorage.list(prefix)).filter(({ lastModified }) => lastModified.getTime() <= now - maximumAge);
  if (old.length === 0) return 0;
  const known = await readKnownKeys(old.map(({ key }) => key));
  let deleted = 0;
  for (const { key } of old)
    if (!known.has(key)) {
      await fileStorage.remove(key);
      deleted += 1;
    }
  return deleted;
}
