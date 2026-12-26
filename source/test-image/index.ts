import sharp from "sharp";

/** The formats `createTestImage` makes. */
export type TestImageFormat = "png" | "jpeg" | "gif" | "webp" | "avif" | "svg" | "heic";

const uint32 = (value: number) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const ascii = (text: string) => [...new TextEncoder().encode(text)];
const box = (type: string, ...payload: number[][]) => {
  const body = payload.flat();
  return [...uint32(8 + body.length), ...ascii(type), ...body];
};
const fullBox = (type: string, ...payload: number[][]) => box(type, [0, 0, 0, 0], ...payload);

/**
 * A HEIC's structure as an iPhone writes it (no decoder here writes HEVC): the file type box (`heic`, compatible
 * `mif1` and `heic`), the meta box with its handler and the image's spatial extent, and a media data box.
 */
const heic = (width: number, height: number) =>
  new Uint8Array([
    ...box("ftyp", ascii("heic"), [0, 0, 0, 0], ascii("mif1heic")),
    ...fullBox(
      "meta",
      fullBox("hdlr", [0, 0, 0, 0], ascii("pict"), new Array(13).fill(0)),
      box("iprp", box("ipco", fullBox("ispe", uint32(width), uint32(height)))),
    ),
    ...box("mdat", [0x12, 0x34, 0x56, 0x78]),
  ]);

/**
 * A real, valid image for tests (a plain color), made by the same decoder that checks uploads: PNG, JPEG, GIF, WebP,
 * AVIF or SVG, 2 by 2 pixels unless asked otherwise. A HEIC has a real structure and size but no decodable picture
 * (nothing here encodes HEVC), which is all `checkUpload` reads of one.
 *
 * @example
 * const png = await createTestImage("png", { width: 5000, height: 1 });
 */
export async function createTestImage(
  format: TestImageFormat,
  { width = 2, height = 2 }: { width?: number; height?: number } = {},
): Promise<Uint8Array> {
  if (format === "heic") return heic(width, height);
  if (format === "svg")
    return new TextEncoder().encode(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="#123456"/></svg>`,
    );
  const image = sharp({ create: { width, height, channels: 3, background: "#123456" } });
  return new Uint8Array(await image[format]().toBuffer());
}
