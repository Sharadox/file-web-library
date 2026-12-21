/** Why a PDF was refused. */
export type PdfRefusal =
  /** It doesn't start with `%PDF-`. */
  | "header"
  /** It doesn't end with `startxref` and `%%EOF` (something was added after the document's end). */
  | "trailer"
  /** It is encrypted, so its content can't be checked. */
  | "encrypted"
  /** JavaScript (`/JavaScript`, `/JS`). */
  | "javascript"
  /** An action that opens another program (`/Launch`). */
  | "launch"
  /** A file inside it (`/EmbeddedFile`, `/EmbeddedFiles`, `/FileAttachment`). */
  | "embedded-file"
  /** An action run on opening (`/OpenAction` with an action rather than a page to show). */
  | "open-action"
  /** Actions run on events (`/AA`). */
  | "additional-action"
  /** A stream filter the check can't look through (`/ASCIIHexDecode`, `/ASCII85Decode`, `/LZWDecode`, `/RunLengthDecode`). */
  | "filter"
  /** A compressed stream larger, once inflated, than allowed (alone or with the others). */
  | "stream";

/** Whether a PDF is safe to store and show as it is. */
export type PdfCheck = { safe: true } | { safe: false; reason: PdfRefusal };

/** The check's limits. */
export interface PdfCheckOptions {
  /** The most bytes inflated from compressed streams, all together (64 MiB by default). */
  maximumInflatedBytes?: number;
}
