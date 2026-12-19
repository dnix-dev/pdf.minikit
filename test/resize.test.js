import assert from "node:assert/strict";
import { test } from "node:test";
import { degrees, PDFDocument } from "pdf-lib";
import { DEFAULT_IMAGE_OPTIONS, PAGE_SIZES, references, sheetFor } from "../lib/layout.js";
import { insetOf } from "../lib/margins.js";
import { resizePage } from "../lib/resize.js";

const all = { ...DEFAULT_IMAGE_OPTIONS, pages: "all" };
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.01, `${actual} != ${expected}`);

test("converting all pages gives wide and tall images the same size", () => {
  assert.deepEqual(sheetFor(2000, 500, true, all).page, PAGE_SIZES.a4);
  assert.deepEqual(sheetFor(500, 2000, true, { ...all, size: "original" }).page, PAGE_SIZES.a4);
});

test("PDF pages are centred on the shared size, rotated or not", async () => {
  const output = await PDFDocument.create();
  for (const angle of [0, 90]) {
    const page = output.addPage([300, 200]);
    page.drawText("hello");
    page.setRotation(degrees(angle));
    resizePage(output, page, { ...all, margin: "none" });
    const box = page.getCropBox();
    const shown = angle ? [box.height, box.width] : [box.width, box.height];
    close(shown[0], PAGE_SIZES.a4[0]);
    close(shown[1], PAGE_SIZES.a4[1]);
    // The old content, once scaled, stays in the middle of the new page.
    const [w, h] = angle ? [200, 300] : [300, 200];
    const scale = Math.min(PAGE_SIZES.a4[0] / w, PAGE_SIZES.a4[1] / h);
    close(box.x + box.width / 2, 150 * scale);
    close(box.y + box.height / 2, 100 * scale);
  }
  await output.save();
});

test("an image follows the PDF page size, and PDF pages are left alone", async () => {
  const match = DEFAULT_IMAGE_OPTIONS;
  assert.deepEqual(sheetFor(100, 100, true, match, { page: [900, 400] }).page, [900, 400]);
  assert.deepEqual(sheetFor(100, 100, true, match).page, PAGE_SIZES.a4);
  assert.equal(sheetFor(100, 100, true, { ...match, pages: "keep" }, { page: [900, 400] }), null);
  // Any chosen margin applies to PDF and image pages alike.
  for (const margin of ["small", "medium"]) {
    const [pdf, image] = [false, true].map((isImage) => sheetFor(900, 400, isImage, { ...match, margin }, { page: [900, 400] }));
    assert.deepEqual(pdf, image);
  }
  const output = await PDFDocument.create();
  const page = output.addPage([300, 200]);
  resizePage(output, page, match);
  assert.deepEqual(page.getSize(), { width: 300, height: 200 });
});

test("images follow the PDF page before them, else the first one", () => {
  const files = [
    { id: "p", kind: "pdf", sizes: [[612, 792], [900, 400]] },
    { id: "i", kind: "image" },
  ];
  const page = (id, fileId, index = 0, rotation = 0) => ({ id, fileId, index, rotation });
  const found = references([page("a", "i"), page("b", "p"), page("c", "p", 1, 90), page("d", "i")], files);
  assert.deepEqual(found.get("a").page, [612, 792]);
  assert.equal(found.get("a").from.id, "b");
  assert.deepEqual(found.get("d").page, [400, 900]);
  assert.equal(found.get("d").from.id, "c");
  assert.equal(references([page("a", "i")], files).size, 0);
});

test("an image copies the PDF page's white border", () => {
  const { box } = sheetFor(100, 100, true, DEFAULT_IMAGE_OPTIONS, { page: [600, 800], inset: [0.1, 0.05] });
  close(box.x, 60);
  close(box.width, 480);
});

test("the white border is measured, mirroring the smaller side", () => {
  const data = new Uint8ClampedArray(100 * 100 * 4).fill(255);
  assert.deepEqual(insetOf(data, 100, 100), [0, 0]);
  // Content from x 10 to 59 and y 5 to 19, as on a page with a few lines at the top.
  for (let y = 5; y < 20; y++) for (let x = 10; x < 60; x++) data.fill(0, (y * 100 + x) * 4, (y * 100 + x) * 4 + 3);
  assert.deepEqual(insetOf(data, 100, 100), [0.1, 0.05]);
});

test("a changed margin shrinks PDF pages without changing their size", async () => {
  const output = await PDFDocument.create();
  const page = output.addPage([300, 200]);
  resizePage(output, page, { ...DEFAULT_IMAGE_OPTIONS, margin: "medium" });
  const box = page.getCropBox();
  close(box.width, 300);
  close(box.height, 200);
  assert.ok(box.x < 0 && box.y < 0);
});
