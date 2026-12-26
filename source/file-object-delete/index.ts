import type { FileStorage } from "@sharadox/file-web-library/file-storage/type";

/**
 * Deletes objects the only safe way, before their rows: each one deleted, then read back to confirm it is gone. One
 * still there stops everything and answers false (the rows must stay, to try again); true when all are gone (a
 * missing one counts as gone). A storage that fails throws.
 *
 * @example
 * if (!(await deleteFileObjects(server.fileStorage, files.map(({ key }) => key)))) return { removed: false, reason: "file-storage" };
 */
export async function deleteFileObjects(fileStorage: FileStorage, keys: readonly string[]): Promise<boolean> {
  for (const key of keys) {
    await fileStorage.remove(key);
    if (await fileStorage.get(key)) return false;
  }
  return true;
}
