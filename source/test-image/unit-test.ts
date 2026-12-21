import { expect, test } from "vitest";
import { sniffImageType } from "@sharadox/file-web-library/image-type";
import { readHeicSize } from "@sharadox/file-web-library/heic-size";
import { createTestImage } from "@sharadox/file-web-library/test-image";

test.each([
  ["png", "image/png"],
  ["jpeg", "image/jpeg"],
  ["gif", "image/gif"],
  ["webp", "image/webp"],
  ["avif", "image/avif"],
  ["svg", "image/svg+xml"],
  ["heic", "image/heic"],
] as const)("makes a real %s", async (format, contentType) => {
  const bytes = await createTestImage(format);
  expect(sniffImageType(bytes)?.contentType).toBe(contentType);
});

test("an SVG of the size asked for", async () => {
  expect(new TextDecoder().decode(await createTestImage("svg", { width: 3, height: 4 }))).toBe(
    '<svg xmlns="http://www.w3.org/2000/svg" width="3" height="4"><rect width="3" height="4" fill="#123456"/></svg>',
  );
});

test("a HEIC of the size asked for: its file type box, then its properties (the image's size), then its data", async () => {
  const heic = await createTestImage("heic", { width: 4032, height: 3024 });
  expect(readHeicSize(heic)).toEqual({ width: 4032, height: 3024 });
  expect(String.fromCharCode(...heic.subarray(4, 12))).toBe("ftypheic");
  expect(String.fromCharCode(...heic.subarray(-8, -4))).toBe("mdat");
});
