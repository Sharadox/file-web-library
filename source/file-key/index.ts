import { isBranchName } from "@sharadox/file-web-library/branch-check";
import type { FileKeyParts } from "@sharadox/file-web-library/file-key/type";

/**
 * The key of a file's object in the Application's bucket (named after the Application), derived from its row:
 * `<branch>/<area>/<thing>/<file id>.<extension>`.
 *
 * @example
 * fileKey({ branch: "index", area: "account", thing: "avatar", fileId, extension: "png" });
 * // "index/account/avatar/0193….png"
 */
export function fileKey({ branch, area, thing, fileId, extension }: FileKeyParts): string {
  return `${branch}/${area}/${thing}/${fileId}.${extension}`;
}

/**
 * The prefix of every object stored under a branch (`<branch>/`); throws for anything that isn't a branch name, so
 * a listing or deletion never reaches beyond one branch.
 *
 * @example
 * fileKeyPrefix("x.development"); // "x.development/"
 */
export function fileKeyPrefix(branch: string): string {
  if (!isBranchName(branch)) throw new Error(`"${branch}" is not a branch name`);
  return `${branch}/`;
}

/** An area: lowercase words of letters and digits joined by single `-` (`account`, `platform`). */
const AREA = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * The prefix of every object of an area under a branch (`<branch>/<area>/`), so a listing or deletion never reaches
 * another application's objects in a shared bucket; throws for anything that isn't a branch name or an area.
 *
 * @example
 * fileAreaPrefix("x.development", "platform"); // "x.development/platform/"
 */
export function fileAreaPrefix(branch: string, area: string): string {
  if (!AREA.test(area)) throw new Error(`"${area}" is not an area`);
  return `${fileKeyPrefix(branch)}${area}/`;
}

/**
 * The quarantine key a browser uploads to before the upload is checked: `<branch>/<area>/upload/<upload id>`, with
 * no extension (its type isn't known yet).
 *
 * @example
 * uploadKey({ branch: "development", area: "platform", uploadId }); // "development/platform/upload/0193…"
 */
export function uploadKey({ branch, area, uploadId }: { branch: string; area: string; uploadId: string }): string {
  return `${branch}/${area}/upload/${uploadId}`;
}
