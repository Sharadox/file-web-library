import { inflateSync } from "node:zlib";
import type { PdfCheck, PdfCheckOptions, PdfRefusal } from "@sharadox/file-web-library/pdf-check/type";

/** The most bytes inflated from a PDF's compressed streams by default: 64 MiB. */
const MAXIMUM_INFLATED_BYTES = 64 * 1024 * 1024;

/**
 * The names refused wherever they appear, in the order their reasons are given (an action on opening comes before
 * actions on events).
 */
const NAMES: [PdfRefusal, string[]][] = [
  ["encrypted", ["Encrypt"]],
  ["javascript", ["JavaScript", "JS"]],
  ["launch", ["Launch"]],
  ["embedded-file", ["EmbeddedFile", "EmbeddedFiles", "FileAttachment"]],
  ["additional-action", ["AA"]],
  ["filter", ["ASCIIHexDecode", "ASCII85Decode", "LZWDecode", "RunLengthDecode", "AHx", "A85", "LZW", "RL"]],
];

/** A name token (`/Name`), up to the next delimiter or white space. */
const NAME = /\/([^\s/<>[\]()%{}]*)/g;

/** The names in some PDF text, with their `#xx` escapes read. */
function namesOf(text: string): Set<string> {
  const names = new Set<string>();
  for (const [, name] of text.matchAll(NAME))
    names.add(name!.replace(/#([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))));
  return names;
}

/** Whether an `/OpenAction` is an action (a dictionary or an indirect object) rather than a page to show (an array). */
const hasOpenAction = (text: string) =>
  [...text.matchAll(/\/Open(?:#41|A)ction\s*(.)/gi)].some(([, next]) => next !== "[");

/** The streams' data (between `stream` and `endstream`), inflated where they inflate; throws past the limit. */
function inflatedStreams(text: string, bytes: Uint8Array, limit: number): string[] {
  const inflated: string[] = [];
  let total = 0;
  for (const match of text.matchAll(/stream\r?\n/g)) {
    const start = match.index + match[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    let data: Buffer;
    try {
      data = inflateSync(bytes.subarray(start, end), { maxOutputLength: limit });
    } catch (error) {
      if ((error as { code?: string }).code === "ERR_BUFFER_TOO_LARGE") throw error;
      continue;
    }
    total += data.length;
    if (total > limit) throw new Error("too much inflated");
    inflated.push(data.toString("latin1"));
  }
  return inflated;
}

/**
 * Whether a PDF is safe to store and offer for download, by its structure and every name in it (also inside
 * Flate-compressed streams, where object streams keep dictionaries): `%PDF-` first; `startxref` and `%%EOF` last,
 * with nothing but white space after (an incremental update is fine; anything appended is not); not encrypted; no
 * JavaScript, launch actions, embedded or attached files, actions on opening (a page to open at is fine) or on events
 * (`/AA`); no stream filters it can't look through; at most `maximumInflatedBytes` inflated in all. Names are read
 * with their `#xx` escapes (`/J#61vaScript` is `/JavaScript`).
 *
 * @example
 * const check = checkPdf(bytes);
 * if (!check.safe) return refuse(check.reason);
 */
export function checkPdf(
  bytes: Uint8Array,
  { maximumInflatedBytes = MAXIMUM_INFLATED_BYTES }: PdfCheckOptions = {},
): PdfCheck {
  const text = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString("latin1");
  if (!text.startsWith("%PDF-")) return { safe: false, reason: "header" };
  if (!/startxref\s+\d+\s+%%EOF\s*$/.test(text)) return { safe: false, reason: "trailer" };
  let texts: string[];
  try {
    texts = [text, ...inflatedStreams(text, bytes, maximumInflatedBytes)];
  } catch {
    return { safe: false, reason: "stream" };
  }
  const names = new Set(texts.flatMap((part) => [...namesOf(part)]));
  const found = NAMES.find(([, refused]) => refused.some((name) => names.has(name)))?.[0];
  if (found && found !== "additional-action" && found !== "filter") return { safe: false, reason: found };
  if (texts.some(hasOpenAction)) return { safe: false, reason: "open-action" };
  return found ? { safe: false, reason: found } : { safe: true };
}
