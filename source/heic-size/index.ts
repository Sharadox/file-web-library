import type { HeicSize } from "@sharadox/file-web-library/heic-size/type";

const uint32 = (bytes: Uint8Array, at: number) =>
  ((bytes[at]! << 24) | (bytes[at + 1]! << 16) | (bytes[at + 2]! << 8) | bytes[at + 3]!) >>> 0;
const ascii = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));

/** The boxes between `start` and `end`, each with where its payload starts and ends; stops at one cut short. */
function* boxes(bytes: Uint8Array, start: number, end: number): Generator<{ type: string; from: number; to: number }> {
  let at = start;
  while (at + 8 <= end) {
    let size = uint32(bytes, at);
    if (size === 0) size = end - at;
    if (size < 8 || at + size > end) return;
    yield { type: ascii(bytes, at + 4, at + 8), from: at + 8, to: at + size };
    at += size;
  }
}

/** The first box of `type` between `start` and `end`. */
const find = (bytes: Uint8Array, start: number, end: number, type: string) =>
  [...boxes(bytes, start, end)].find((box) => box.type === type);

/**
 * A HEIC image's size, read from its structure without decoding it (no decoder Next.js uses reads HEVC): the largest
 * image spatial extent (`ispe`) among its item properties (`meta` → `iprp` → `ipco`), which is the whole image when
 * it is a grid of tiles, as an iPhone's photos are. Undefined when the structure has none, or is cut short.
 *
 * @example
 * readHeicSize(bytes); // { width: 4032, height: 3024 }
 */
export function readHeicSize(bytes: Uint8Array): HeicSize | undefined {
  const meta = find(bytes, 0, bytes.length, "meta");
  // `meta` is a full box: its version and flags come before its children.
  const properties = meta && find(bytes, meta.from + 4, meta.to, "iprp");
  const container = properties && find(bytes, properties.from, properties.to, "ipco");
  if (!container) return undefined;
  let size: HeicSize | undefined;
  for (const box of boxes(bytes, container.from, container.to)) {
    if (box.type !== "ispe" || box.to - box.from < 12) continue;
    const width = uint32(bytes, box.from + 4);
    const height = uint32(bytes, box.from + 8);
    if (width === 0 || height === 0) continue;
    if (!size || width * height > size.width * size.height) size = { width, height };
  }
  return size;
}
