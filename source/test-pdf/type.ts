/** What a test PDF holds beyond its one empty page. */
export interface TestPdfOptions {
  /** More entries of the catalog's dictionary (`/OpenAction 4 0 R`). */
  catalog?: string;
  /** More objects, numbered from 4 (after the catalog, the pages and the page): text, or bytes kept as they are. */
  objects?: (string | Uint8Array)[];
  /** More entries of the trailer's dictionary (`/Encrypt 4 0 R`). */
  trailer?: string;
}
