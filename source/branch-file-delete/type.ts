/** What deleting a branch's files came to. */
export type BranchFileDelete =
  /** How many files (with their rows), uploads, and objects without a row were deleted. */
  | { deleted: true; files: number; uploads: number; objects: number }
  | {
      deleted: false;
      /**
       * `branch-invalid`: not a branch name; `branch-protected`: `index`, `development` or the server's own branch;
       * `file-storage`: an object was still there after deleting it; `file-kept`: another row keeps one of its files.
       * What is left stays, to try again.
       */
      reason: "branch-invalid" | "branch-protected" | "file-storage" | "file-kept";
    };
