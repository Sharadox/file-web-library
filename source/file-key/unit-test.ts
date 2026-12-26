import { expect, test } from "vitest";
import { fileAreaPrefix, fileKey, fileKeyPrefix, uploadKey } from "@sharadox/file-web-library/file-key";

test("an object's key in the application's bucket: branch, area, thing, the file's id and extension", () => {
  expect(
    fileKey({
      branch: "punishment.development",
      area: "account",
      thing: "avatar",
      fileId: "0193a1b2-0000-7000-8000-000000000000",
      extension: "svg",
    }),
  ).toBe("punishment.development/account/avatar/0193a1b2-0000-7000-8000-000000000000.svg");
});

test("a branch's prefix, only for a valid branch name", () => {
  expect(fileKeyPrefix("index")).toBe("index/");
  expect(() => fileKeyPrefix("../index")).toThrow("not a branch name");
});

test("an area's prefix under a branch, only for a valid branch and area", () => {
  expect(fileAreaPrefix("index", "platform")).toBe("index/platform/");
  expect(() => fileAreaPrefix("../index", "platform")).toThrow("not a branch name");
  expect(() => fileAreaPrefix("index", "../platform")).toThrow('"../platform" is not an area');
  expect(() => fileAreaPrefix("index", "Platform")).toThrow("not an area");
});

test("an upload's quarantine key: its branch and area, `upload`, and the upload's id, without an extension", () => {
  expect(uploadKey({ branch: "development", area: "platform", uploadId: "0193a1b2-0000-7000-8000-000000000000" })).toBe(
    "development/platform/upload/0193a1b2-0000-7000-8000-000000000000",
  );
});
