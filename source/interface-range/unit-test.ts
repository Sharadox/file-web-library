// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

// Applications install this library beside interface-web-library 0.7 (through account-web-library and directly):
// an older range would give them a second copy of every interface piece, styles included.
test("interface-web-library is required at the release the applications use, so they share one copy", () => {
  const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")) as {
    dependencies: Record<string, string>;
  };

  expect(packageJson.dependencies["@sharadox/interface-web-library"]).toBe("^0.7.1");
});
