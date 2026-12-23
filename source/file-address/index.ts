/**
 * Whether an address is a stored file's (`/file/…`, the application's route that redirects to storage), which a link
 * must never prefetch (draw it with `FileLink`).
 *
 * @example
 * isFileAddress("/file/018f….pdf"); // true
 * isFileAddress("/en/work/1"); // false
 */
export function isFileAddress(href: string) {
  return href.startsWith("/file/");
}
