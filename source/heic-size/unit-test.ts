import { expect, test } from "vitest";
import { readHeicSize } from "@sharadox/file-web-library/heic-size";

const join = (...parts: number[][]) => parts.flat();
const ascii = (text: string) => [...new TextEncoder().encode(text)];
const uint32 = (value: number) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255];
const box = (type: string, ...payload: number[][]) => {
  const body = join(...payload);
  return [...uint32(8 + body.length), ...ascii(type), ...body];
};
/** A full box: a version and flags before its payload. */
const fullBox = (type: string, ...payload: number[][]) => box(type, [0, 0, 0, 0], ...payload);
const ispe = (width: number, height: number) => fullBox("ispe", uint32(width), uint32(height));
const FTYP = box("ftyp", ascii("heic"), [0, 0, 0, 0], ascii("mif1heic"));
const meta = (...properties: number[][]) =>
  fullBox(
    "meta",
    fullBox("hdlr", [0, 0, 0, 0], ascii("pict"), new Array(13).fill(0)),
    box("iprp", box("ipco", ...properties)),
  );
const heic = (...parts: number[][]) => new Uint8Array(join(...parts));

test("the size of the whole image: the largest of its image spatial extents (an iPhone photo's grid, not a tile)", () => {
  expect(readHeicSize(heic(FTYP, meta(ispe(512, 512), ispe(4032, 3024), ispe(320, 240)), box("mdat", [1, 2])))).toEqual(
    {
      width: 4032,
      height: 3024,
    },
  );
});

test("properties after others (a color profile) and boxes before the meta box are walked past", () => {
  const colr = box("colr", ascii("nclx"), [0, 1, 0, 1, 0, 1, 0]);
  expect(readHeicSize(heic(FTYP, box("free", [0, 0]), meta(colr, ispe(30, 20))))).toEqual({ width: 30, height: 20 });
});

test("nothing when there is no size to read: no meta box, no properties, no extent, or boxes cut short", () => {
  expect(readHeicSize(heic(FTYP, box("mdat", [1])))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, fullBox("meta", fullBox("hdlr", ascii("pict")))))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, meta(box("colr", ascii("nclx")))))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, meta(fullBox("ispe", uint32(30)))))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, [0, 0, 1, 0, ...ascii("meta")]))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, [0, 0, 0, 4, ...ascii("meta")]))).toBeUndefined();
  expect(readHeicSize(heic(FTYP, meta(ispe(0, 20))))).toBeUndefined();
  expect(readHeicSize(heic([0, 0, 0]))).toBeUndefined();
});

test("a box whose size runs to the end of the file (size 0) is read to its end", () => {
  const body = meta(ispe(7, 9)).slice(8);
  expect(readHeicSize(heic(FTYP, [0, 0, 0, 0, ...ascii("meta"), ...body]))).toEqual({ width: 7, height: 9 });
});
