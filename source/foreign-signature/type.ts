/** A format whose signature was found inside a file of another format. */
export type ForeignFormat = "zip" | "pdf" | "rar" | "7z" | "html" | "php";

/** What to look for. */
export interface ForeignSignatureOptions {
  /** Formats not looked for (a PDF's own `%PDF-`, or markup its text may name). */
  ignore?: readonly ForeignFormat[];
}
