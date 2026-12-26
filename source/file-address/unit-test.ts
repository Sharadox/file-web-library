import { expect, test } from "vitest";
import { isFileAddress } from "@sharadox/file-web-library/file-address";

test("tells a stored file's address from a page's", () => {
  expect(isFileAddress("/file/f1.pdf")).toBe(true);
  expect(isFileAddress("/en/work/1")).toBe(false);
  expect(isFileAddress("https://example.com/file/f1.pdf")).toBe(false);
});
