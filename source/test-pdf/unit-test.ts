import { expect, test } from "vitest";
import { createTestPdf } from "@sharadox/file-web-library/test-pdf";

const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

test("a one-page PDF with its header, objects, cross-reference table and trailer", () => {
  const pdf = text(createTestPdf());
  expect(pdf.startsWith("%PDF-1.7\n")).toBe(true);
  expect(pdf).toContain("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj");
  expect(pdf).toContain("trailer\n<< /Size 4 /Root 1 0 R >>");
  expect(pdf.endsWith("%%EOF\n")).toBe(true);
  const start = Number(/startxref\n(\d+)/.exec(pdf)![1]);
  expect(pdf.slice(start, start + 4)).toBe("xref");
  const offset = Number(/\n(\d{10}) 00000 n/.exec(pdf)![1]);
  expect(pdf.slice(offset, offset + 7)).toBe("1 0 obj");
});

test("more in the catalog, more objects (numbered after the page) and more in the trailer", () => {
  const pdf = text(
    createTestPdf({
      catalog: "/OpenAction 4 0 R",
      objects: ["<< /S /JavaScript /JS (app.alert(1)) >>"],
      trailer: "/Encrypt 4 0 R",
    }),
  );
  expect(pdf).toContain("<< /Type /Catalog /Pages 2 0 R /OpenAction 4 0 R >>");
  expect(pdf).toContain("4 0 obj\n<< /S /JavaScript /JS (app.alert(1)) >>\nendobj");
  expect(pdf).toContain("<< /Size 5 /Root 1 0 R /Encrypt 4 0 R >>");
});

test("objects given as bytes stay as they are (a compressed stream)", () => {
  const pdf = createTestPdf({ objects: [new Uint8Array([0x3c, 0x3c, 0x3e, 0x3e, 0xff])] });
  expect(text(pdf)).toContain("4 0 obj\n<<>>\u00ff\nendobj");
});
