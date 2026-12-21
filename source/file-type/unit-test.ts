import { expect, test } from "vitest";
import { FILE_TYPES, IMAGE_FILE_TYPES, fileTypeOf } from "@sharadox/file-web-library/file-type";

test("every type stored: its media type, its object's extension, the names it may have, and its table", () => {
  expect(
    FILE_TYPES.map(({ identifier, contentType, extension, table }) => [identifier, contentType, extension, table]),
  ).toEqual([
    ["png", "image/png", "png", "file_png"],
    ["jpeg", "image/jpeg", "jpg", "file_jpeg"],
    ["gif", "image/gif", "gif", "file_gif"],
    ["webp", "image/webp", "webp", "file_webp"],
    ["avif", "image/avif", "avif", "file_avif"],
    ["svg", "image/svg+xml", "svg", "file_svg"],
    ["heic", "image/heic", "heic", "file_heic"],
    ["pdf", "application/pdf", "pdf", "file_pdf"],
  ]);
  expect(fileTypeOf("image/jpeg")?.fileNameExtensions).toEqual(["jpg", "jpeg", "jfif"]);
  expect(fileTypeOf("image/heic")).toMatchObject({
    fileNameExtensions: ["heic", "heif"],
    declaredTypes: ["image/heic", "image/heif"],
  });
  expect(fileTypeOf("application/pdf")?.declaredTypes).toEqual(["application/pdf"]);
  expect(fileTypeOf("text/html")).toBeUndefined();
});

test("the image types an upload may be by default: what a browser shows (not HEIC), and not PDF", () => {
  expect(IMAGE_FILE_TYPES).toEqual(["png", "jpeg", "gif", "webp", "avif", "svg"]);
});
