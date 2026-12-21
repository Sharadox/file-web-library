/**
 * What removing files came to: how many were removed; or `file-storage`: an object was still there after deleting
 * it; or `file-kept`: another row keeps one of the files (`RESTRICT`, such as a document with legal value). Either
 * way every row stays (and in `file-kept`, every object too), to try again.
 */
export type FileDelete = { removed: true; count: number } | { removed: false; reason: "file-storage" | "file-kept" };
