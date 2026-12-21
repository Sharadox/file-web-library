import type { TestPdfOptions } from "@sharadox/file-web-library/test-pdf/type";

const latin1 = (text: string) => Buffer.from(text, "latin1");

/**
 * A real PDF for tests: one empty page, with its header, numbered objects, cross-reference table and trailer, and
 * whatever else is asked for (catalog or trailer entries, more objects), to test what `checkPdf` refuses.
 *
 * @example
 * const pdf = createTestPdf({ objects: ["<< /S /JavaScript /JS (app.alert(1)) >>"] });
 */
export function createTestPdf({ catalog, objects = [], trailer }: TestPdfOptions = {}): Uint8Array {
  const bodies: (string | Uint8Array)[] = [
    `<< /Type /Catalog /Pages 2 0 R${catalog ? ` ${catalog}` : ""} >>`,
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 10 10] >>",
    ...objects,
  ];
  const parts: Buffer[] = [latin1("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n")];
  let length = parts[0]!.length;
  const offsets: number[] = [];
  bodies.forEach((body, index) => {
    offsets.push(length);
    const part = Buffer.concat([
      latin1(`${index + 1} 0 obj\n`),
      typeof body === "string" ? latin1(body) : Buffer.from(body),
      latin1("\nendobj\n"),
    ]);
    parts.push(part);
    length += part.length;
  });
  const table = offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  parts.push(
    latin1(
      `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n${table}trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R${
        trailer ? ` ${trailer}` : ""
      } >>\nstartxref\n${length}\n%%EOF\n`,
    ),
  );
  return new Uint8Array(Buffer.concat(parts));
}
