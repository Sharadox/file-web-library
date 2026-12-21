import { deflateSync } from "node:zlib";
import { expect, test } from "vitest";
import { checkPdf } from "@sharadox/file-web-library/pdf-check";
import { createTestPdf } from "@sharadox/file-web-library/test-pdf";

const bytes = (...parts: (string | Uint8Array)[]) =>
  new Uint8Array(parts.flatMap((part) => (typeof part === "string" ? [...Buffer.from(part, "latin1")] : [...part])));
/** A stream object of `content`, compressed. */
const flate = (content: string, filter = "/FlateDecode") => {
  const data = deflateSync(Buffer.from(content, "latin1"));
  return bytes(`<< /Length ${data.length} /Filter ${filter} >>\nstream\n`, data, "\nendstream");
};

test("a plain PDF is safe; so are a link, a destination to open at, and an incremental update", () => {
  expect(checkPdf(createTestPdf())).toEqual({ safe: true });
  expect(checkPdf(createTestPdf({ catalog: "/OpenAction [3 0 R /Fit]" }))).toEqual({ safe: true });
  expect(checkPdf(createTestPdf({ objects: ["<< /S /URI /URI (https://example.com) >>"] }))).toEqual({ safe: true });
  expect(checkPdf(bytes(createTestPdf(), "1 0 obj\n<< >>\nendobj\nstartxref\n0\n%%EOF\r\n \t"))).toEqual({
    safe: true,
  });
  expect(checkPdf(createTestPdf({ objects: [flate("BT /F1 12 Tf (Hello) Tj ET")] }))).toEqual({ safe: true });
});

test("the header must come first and the trailer last (nothing hidden after it)", () => {
  expect(checkPdf(bytes(" ", createTestPdf()))).toEqual({ safe: false, reason: "header" });
  expect(checkPdf(bytes("%PDF-"))).toEqual({ safe: false, reason: "trailer" });
  expect(checkPdf(bytes(createTestPdf(), "PK\u0003\u0004"))).toEqual({ safe: false, reason: "trailer" });
  expect(checkPdf(bytes("%PDF-1.7\n%%EOF"))).toEqual({ safe: false, reason: "trailer" });
});

test.each([
  ["/Encrypt 4 0 R", "trailer", "encrypted"],
  ["/OpenAction 4 0 R", "catalog", "open-action"],
  ["/OpenAction << /S /GoTo /D [3 0 R /Fit] >>", "catalog", "open-action"],
  ["/AA << /O 4 0 R >>", "catalog", "additional-action"],
  ["/Names << /JavaScript 4 0 R >>", "catalog", "javascript"],
  ["/Names << /EmbeddedFiles 4 0 R >>", "catalog", "embedded-file"],
] as const)("refuses %s in the %s", (entry, place, reason) => {
  expect(checkPdf(createTestPdf({ [place]: entry }))).toEqual({ safe: false, reason });
});

test.each([
  ["<< /S /JavaScript /JS (app.alert(1)) >>", "javascript"],
  ["<< /S /Launch /F (calc.exe) >>", "launch"],
  ["<< /Type /EmbeddedFile /Length 0 >>\nstream\n\nendstream", "embedded-file"],
  ["<< /Type /Annot /Subtype /FileAttachment >>", "embedded-file"],
  ["<< /Type /Annot /AA << /E 5 0 R >> >>", "additional-action"],
] as const)("refuses an object %s", (object, reason) => {
  expect(checkPdf(createTestPdf({ objects: [object] }))).toEqual({ safe: false, reason });
});

test("names written with # escapes are read as they mean", () => {
  expect(checkPdf(createTestPdf({ objects: ["<< /S /J#61vaScript /J#53 (x) >>"] }))).toEqual({
    safe: false,
    reason: "javascript",
  });
  // A longer name is another name.
  expect(checkPdf(createTestPdf({ objects: ["<< /JSON (x) /AAB 1 /Launcher 2 >>"] }))).toEqual({ safe: true });
});

test("looks inside compressed streams (object streams hide dictionaries there)", () => {
  expect(
    checkPdf(createTestPdf({ objects: [flate("5 0 << /S /JavaScript /JS (x) >>", "/FlateDecode /Type /ObjStm")] })),
  ).toEqual({
    safe: false,
    reason: "javascript",
  });
});

test("refuses filters it can't look through, a stream that inflates past the limit, and too much inflated altogether", () => {
  expect(checkPdf(createTestPdf({ objects: [flate("x", "[/ASCIIHexDecode /FlateDecode]")] }))).toEqual({
    safe: false,
    reason: "filter",
  });
  expect(checkPdf(createTestPdf({ objects: ["<< /Filter /LZW >>"] }))).toEqual({ safe: false, reason: "filter" });
  const big = flate("0".repeat(10_000));
  expect(checkPdf(createTestPdf({ objects: [big] }), { maximumInflatedBytes: 1_000 })).toEqual({
    safe: false,
    reason: "stream",
  });
  expect(checkPdf(createTestPdf({ objects: [big, big] }), { maximumInflatedBytes: 15_000 })).toEqual({
    safe: false,
    reason: "stream",
  });
});

test("a stream that isn't compressed, or is cut short, is read as it is", () => {
  expect(checkPdf(createTestPdf({ objects: ["<< /Length 3 >>\nstream\r\nabc\nendstream"] }))).toEqual({ safe: true });
  expect(checkPdf(bytes(createTestPdf(), "").slice(0, 0))).toEqual({ safe: false, reason: "header" });
  expect(checkPdf(bytes("%PDF-1.7\n4 0 obj << >>\nstream\nabc\nstartxref\n0\n%%EOF"))).toEqual({ safe: true });
});
