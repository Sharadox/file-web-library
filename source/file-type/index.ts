import type { FileType, FileTypeIdentifier } from "@sharadox/file-web-library/file-type/type";

const type = (
  identifier: FileTypeIdentifier,
  contentType: FileType["contentType"],
  extension: FileType["extension"],
  fileNameExtensions: string[] = [extension],
  declaredTypes: string[] = [contentType],
): FileType => ({ identifier, contentType, extension, fileNameExtensions, declaredTypes, table: `file_${identifier}` });

/**
 * Every type of file stored, each a table of its own (every file has exactly one row among them): the images a
 * browser shows (PNG, JPEG, GIF, WebP, AVIF, SVG), HEIC (iPhones' photos) and PDF.
 *
 * @example
 * FILE_TYPES.map(({ table }) => table); // ["file_png", "file_jpeg", …, "file_pdf"]
 */
export const FILE_TYPES: readonly FileType[] = [
  type("png", "image/png", "png"),
  type("jpeg", "image/jpeg", "jpg", ["jpg", "jpeg", "jfif"]),
  type("gif", "image/gif", "gif"),
  type("webp", "image/webp", "webp"),
  type("avif", "image/avif", "avif"),
  type("svg", "image/svg+xml", "svg"),
  type("heic", "image/heic", "heic", ["heic", "heif"], ["image/heic", "image/heif"]),
  type("pdf", "application/pdf", "pdf"),
];

/**
 * The types an upload may be when nothing else is asked for: the images every browser shows (not HEIC, not PDF).
 *
 * @example
 * checkUpload(bytes, { declaredType, types: [...IMAGE_FILE_TYPES, "heic"] });
 */
export const IMAGE_FILE_TYPES: readonly FileTypeIdentifier[] = ["png", "jpeg", "gif", "webp", "avif", "svg"];

/**
 * The type stored with a media type (`image/png`), or undefined.
 *
 * @example
 * fileTypeOf("image/jpeg")?.extension; // "jpg"
 */
export function fileTypeOf(contentType: string): FileType | undefined {
  return FILE_TYPES.find((one) => one.contentType === contentType);
}
