import sharp from "sharp";
import { FILE_TYPES, IMAGE_FILE_TYPES } from "@sharadox/file-web-library/file-type";
import { findForeignSignature } from "@sharadox/file-web-library/foreign-signature";
import { readHeicSize } from "@sharadox/file-web-library/heic-size";
import { findImageEnd } from "@sharadox/file-web-library/image-end";
import { sniffImageType } from "@sharadox/file-web-library/image-type";
import { checkPdf } from "@sharadox/file-web-library/pdf-check";
import { checkSvg } from "@sharadox/file-web-library/svg-check";
import type { FileType } from "@sharadox/file-web-library/file-type/type";
import type { ImageType } from "@sharadox/file-web-library/image-type/type";
import type { UploadCheck, UploadCheckOptions, UploadRefusal } from "@sharadox/file-web-library/upload-check/type";

/** The largest upload accepted by default: 5 MiB. */
export const UPLOAD_MAXIMUM_BYTES = 5 * 1024 * 1024;

/** The widest and highest image accepted by default, in pixels. */
export const UPLOAD_MAXIMUM_SIDE = 4096;

/** The most pixels decoded by default, every frame of an animation together: four full-size frames. */
export const UPLOAD_MAXIMUM_PIXELS = 4 * UPLOAD_MAXIMUM_SIDE * UPLOAD_MAXIMUM_SIDE;

const refuse = (reason: UploadRefusal): UploadCheck => ({ accepted: false, reason });

/** Whether an SVG is UTF-8 text that `checkSvg` calls safe. */
function safeSvg(bytes: Uint8Array): boolean {
  try {
    return checkSvg(new TextDecoder("utf-8", { fatal: true }).decode(bytes)).safe;
  } catch {
    return false;
  }
}

/** The real type of some bytes: a PDF by its header, else an image by `sniffImageType`. */
const sniff = (bytes: Uint8Array): ImageType | { contentType: "application/pdf"; extension: "pdf" } | undefined =>
  Buffer.from(bytes.buffer, bytes.byteOffset, Math.min(bytes.byteLength, 5)).toString("latin1") === "%PDF-"
    ? { contentType: "application/pdf", extension: "pdf" }
    : sniffImageType(bytes);

/** A PDF's own checks: nothing but a PDF inside (its text may name web pages), then `checkPdf`. */
function checkPdfUpload(bytes: Uint8Array): UploadCheck {
  if (findForeignSignature(bytes, { ignore: ["pdf", "html", "php"] })) return refuse("polyglot");
  const check = checkPdf(bytes);
  if (!check.safe) return refuse(check.reason === "trailer" ? "corrupt" : "unsafe");
  return { accepted: true, contentType: "application/pdf", extension: "pdf" };
}

/**
 * The security checks every upload passes before it is stored, exactly as it came (never re-encoded), whatever the
 * browser checked. In order: some bytes, under the byte limit (`maximumPdfBytes` for a PDF); one of `types` by its
 * real bytes (by default the images a browser shows: PNG, JPEG, GIF, WebP, AVIF, SVG; HEIC and PDF when asked); one
 * of the types it may be declared as, and a file name ending in one of its type's extensions; then by type:
 *
 * - SVG: nothing that could run or load anything (`checkSvg`);
 * - PDF: no other file inside, and safe by `checkPdf` (no JavaScript, launch or open actions, embedded files,
 *   encryption, or anything after its end);
 * - every image: no polyglot (another format's signature inside, such as a zip, PDF or web page, or anything after
 *   the image's own end);
 * - HEIC: its size read from its structure (`readHeicSize`), within the width, height and pixel limits; it isn't
 *   decoded (no decoder Next.js uses reads HEVC);
 * - the other images: decoded whole (every frame) by the decoder Next.js uses (sharp), which proves it is valid and
 *   gives its size, within the width, height and pixel limits.
 *
 * @example
 * const check = await checkUpload(bytes, { declaredType: file.type, fileName: file.name, types: ["jpeg", "heic", "pdf"] });
 * if (!check.accepted) return refuse(check.reason);
 */
export async function checkUpload(
  bytes: Uint8Array,
  {
    declaredType,
    fileName,
    types = IMAGE_FILE_TYPES,
    maximumBytes = UPLOAD_MAXIMUM_BYTES,
    maximumPdfBytes = maximumBytes,
    maximumWidth = UPLOAD_MAXIMUM_SIDE,
    maximumHeight = UPLOAD_MAXIMUM_SIDE,
    maximumPixels = UPLOAD_MAXIMUM_PIXELS,
  }: UploadCheckOptions,
): Promise<UploadCheck> {
  if (bytes.length === 0) return refuse("empty");
  if (bytes.length > Math.max(maximumBytes, types.includes("pdf") ? maximumPdfBytes : 0)) return refuse("size");
  const sniffed = sniff(bytes);
  const type: FileType | undefined = FILE_TYPES.find(
    (one) => one.contentType === sniffed?.contentType && types.includes(one.identifier),
  );
  if (!sniffed || !type) return refuse("type");
  if (bytes.length > (type.identifier === "pdf" ? maximumPdfBytes : maximumBytes)) return refuse("size");
  if (!type.declaredTypes.includes(declaredType.split(";")[0]!.trim().toLowerCase())) return refuse("mismatch");
  if (fileName !== undefined) {
    const dot = fileName.lastIndexOf(".");
    if (dot < 0 || !type.fileNameExtensions.includes(fileName.slice(dot + 1).toLowerCase())) return refuse("extension");
  }
  if (sniffed.contentType === "application/pdf") return checkPdfUpload(bytes);
  if (sniffed.contentType === "image/svg+xml" && !safeSvg(bytes)) return refuse("unsafe");
  if (findForeignSignature(bytes)) return refuse("polyglot");
  const end = findImageEnd(bytes, sniffed.contentType);
  if (end === undefined) return refuse("corrupt");
  if (end < bytes.length) return refuse("polyglot");
  if (sniffed.contentType === "image/heic") {
    const size = readHeicSize(bytes);
    if (!size) return refuse("corrupt");
    if (size.width > maximumWidth || size.height > maximumHeight || size.width * size.height > maximumPixels)
      return refuse("dimensions");
    return { accepted: true, ...sniffed, ...size };
  }
  try {
    const image = sharp(bytes, { failOn: "error", limitInputPixels: maximumPixels, animated: true });
    const { width, height, pageHeight = height } = await image.metadata();
    if (width > maximumWidth || pageHeight > maximumHeight) return refuse("dimensions");
    await image.stats();
    return { accepted: true, ...sniffed, width, height: pageHeight };
  } catch (error) {
    return refuse(/pixel limit/i.test(String(error)) ? "dimensions" : "corrupt");
  }
}
