import assert from "node:assert/strict";
import { test } from "node:test";
import { degrees, PDFDocument } from "pdf-lib";
import { convertMargin, DEFAULT_IMAGE_OPTIONS, PAGE_SIZES, references, sheetFor } from "../lib/layout.js";
import { insetOf } from "../lib/margins.js";
import { rotatePages, setPerPage, shapePages, deletePages, groupPages, moveGroup, movePage } from "../lib/pages.js";
import { stampPlacement } from "../lib/stamp-pdf.js";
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
  assert.deepEqual(sheetFor(100, 100, true, { ...match, pages: "keep" }, { page: [900, 400] }).page, PAGE_SIZES.a4);
  // Any chosen margin applies to PDF and image pages alike.
  for (const margin of ["small", "medium"]) {
    const [pdf, image] = [false, true].map((isImage) => sheetFor(900, 400, isImage, { ...match, margin }, { page: [900, 400] }));
    assert.deepEqual([pdf.page, pdf.box], [image.page, image.box]);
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

test("an image can sit at the top or bottom of its page", () => {
  const at = (position) =>
    sheetFor(100, 100, true, { ...all, position, margin: "small" }).box;
  close(at("bottom").y, 18);
  close(at("top").y + at("top").height, PAGE_SIZES.a4[1] - 18);
});

test("a dragged image keeps its place and stays on the page", () => {
  const match = DEFAULT_IMAGE_OPTIONS;
  const like = { page: [600, 800] };
  const { box } = sheetFor(100, 100, true, match, like, { cx: 0.5, cy: 0.25, scale: 0.5 });
  assert.deepEqual(box, { width: 300, height: 300, x: 150, y: 450 });
  const pushed = sheetFor(100, 100, true, match, like, { cx: 2, cy: 2, scale: 9 }).box;
  assert.deepEqual(pushed, { width: 600, height: 600, x: 0, y: 0 });
});

test("one page's position overrides the menu and keeps a resized image's size", () => {
  const options = { ...DEFAULT_IMAGE_OPTIONS, position: "bottom" };
  const { box } = sheetFor(100, 100, true, options, { page: [600, 800] }, { position: "top", scale: 0.5 });
  assert.deepEqual(box, { width: 300, height: 300, x: 150, y: 500 });
});

test("a tall image can sit left or right, on one axis at a time", () => {
  const like = { page: [600, 800] };
  const at = (options, place) => sheetFor(100, 200, true, { ...DEFAULT_IMAGE_OPTIONS, ...options }, like, place).box;
  assert.equal(at({ align: "left" }).x, 0);
  assert.equal(at({ align: "right" }).x, 200);
  assert.equal(at({ align: "right" }, { align: "left" }).x, 0);
  // Dragged, then sent left: the dragged height stays.
  const dragged = at({}, { cx: undefined, cy: 0.25, align: "left", scale: 0.5 });
  assert.deepEqual(dragged, { width: 200, height: 400, x: 0, y: 400 });
});

test("images that follow one another share pages, and PDF pages break the run", () => {
  const pages = ["i1", "i2", "i3", "p1", "i4"].map((id) => ({ id }));
  const groups = groupPages(pages, (page) => page.id[0] === "i", "2");
  assert.deepEqual(groups.map((group) => group.map((page) => page.id).join()), ["i1,i2", "i3", "p1", "i4"]);
});

test("a shared page gives each image its own cell", () => {
  const options = { ...DEFAULT_IMAGE_OPTIONS, perPage: "4" };
  const sheets = [0, 1, 2, 3].map((slot) => sheetFor(100, 100, true, options, null, undefined, slot));
  const [width, height] = PAGE_SIZES.a4;
  for (const { page, box, cell } of sheets) {
    assert.deepEqual(page, PAGE_SIZES.a4);
    close(cell.width, (width - 12) / 2);
    close(cell.height, (height - 12) / 2);
    assert.ok(box.x >= cell.x && box.y >= cell.y - 0.01 && box.x + box.width <= cell.x + cell.width + 0.01);
  }
  // Left to right, then down.
  assert.ok(sheets[1].cell.x > sheets[0].cell.x && sheets[2].cell.y < sheets[0].cell.y);
});

const images = (page) => page.id[0] === "i";
const grouped = (pages, perPage = "2") =>
  groupPages(pages, images, perPage).map((group) => group.map((page) => page.id).join()).join(" ");
const list = (...ids) => ids.map((id) => ({ id }));

test("moving an output page keeps every group, even a part-filled one", () => {
  const moved = moveGroup(list("i1", "i2", "i3"), images, "2", "i3", "i1");
  assert.equal(grouped(moved), "i3 i1,i2");
  // Another images-per-page setting groups afresh.
  assert.equal(grouped(moved, "4"), "i3,i1,i2");
  const past = moveGroup(list("i1", "i2", "p1", "i3"), images, "2", "i1", "p1");
  assert.equal(grouped(past), "p1 i1,i2 i3");
});

test("moving or deleting one image leaves the kept groups in place", () => {
  const pages = moveGroup(list("i1", "i2", "i3", "i4", "i5"), images, "2", "i5", "i1");
  assert.equal(grouped(pages), "i5 i1,i2 i3,i4");
  assert.equal(grouped(deletePages(pages, new Set(["i1"]), groupPages(pages, images, "2"))), "i5 i2 i3,i4");
  assert.equal(grouped(movePage(pages, "i1", "i4", groupPages(pages, images, "2"))), "i5 i2 i3,i4 i1");
  assert.equal(grouped(movePage(pages, "i4", "i1", groupPages(pages, images, "2"))), "i5 i4,i1 i2 i3");
});

test("one page can be made portrait or landscape", async () => {
  const match = { ...DEFAULT_IMAGE_OPTIONS, turn: "landscape" };
  const like = { page: [600, 800] };
  assert.deepEqual(sheetFor(100, 100, true, match, like).page, [800, 600]);
  assert.deepEqual(sheetFor(100, 100, true, { ...match, pages: "all" }).page, [...PAGE_SIZES.a4].reverse());
  assert.deepEqual(sheetFor(100, 100, true, { ...match, perPage: "4" }, like).page, [800, 600]);
  const output = await PDFDocument.create();
  const page = output.addPage([600, 800]);
  resizePage(output, page, match);
  close(page.getCropBox().width, 800);
  close(page.getCropBox().height, 600);
  // Already that shape, so it is left alone.
  assert.equal(sheetFor(800, 600, false, match, { page: [800, 600] }), null);
  assert.deepEqual(shapePages([{ id: "a" }, { id: "b" }], new Set(["b"]), "portrait")[1].orientation, "portrait");
});

test("one page can hold its own number of images", () => {
  const all = list("i1", "i2", "i3", "i4", "i5");
  const two = setPerPage(all, images, new Set(["i1"]), "2");
  assert.equal(grouped(two, "1"), "i1,i2 i3 i4 i5");
  assert.equal(grouped(two, "4"), "i1,i2 i3,i4,i5");
  // Four selected, two to a page, makes two pages.
  assert.equal(grouped(setPerPage(all, images, new Set(["i1", "i2", "i3", "i4"]), "2"), "1"), "i1,i2 i3,i4 i5");
  assert.equal(grouped(setPerPage(two, images, new Set(["i1", "i2"]), undefined), "1"), "i1 i2 i3 i4 i5");
  // The setting stays with the page when its first image goes.
  const groups = groupPages(two, images, "1");
  assert.equal(grouped(deletePages(two, new Set(["i1"]), groups), "1"), "i2,i3 i4 i5");
});

test("an added image is centred where it was put, however it is turned", () => {
  const stamp = { cx: 100, cy: 200, width: 40, height: 20 };
  for (const turn of [0, 90, 180, 270]) {
    const { x, y, rotate } = stampPlacement({ ...stamp, turn });
    // The centre, found again from the corner pdf-lib turns about.
    const angle = (rotate.angle * Math.PI) / 180;
    close(x + 20 * Math.cos(angle) - 10 * Math.sin(angle), 100);
    close(y + 20 * Math.sin(angle) + 10 * Math.cos(angle), 200);
  }
});

test("a stretched image keeps its stretch through rotation", () => {
  const like = { page: [600, 800] };
  const { box } = sheetFor(100, 100, true, DEFAULT_IMAGE_OPTIONS, like, { scale: 0.5, stretch: 2 });
  assert.deepEqual([box.width, box.height], [300, 600]);
  const [turned] = rotatePages([{ id: "a", rotation: 0, place: { stretch: 2 } }], new Set(["a"]), 90);
  assert.equal(turned.place.stretch, 0.5);
  assert.equal(rotatePages([turned], new Set(["a"]), 180)[0].place.stretch, 0.5);
});

test("a custom margin is typed in millimetres, within limits", () => {
  const gap = (customMargin, like) =>
    sheetFor(100, 100, true, { ...DEFAULT_IMAGE_OPTIONS, margin: "custom", customMargin }, like).area.x;
  assert.ok(Math.abs(gap("25.4") - 72) < 1e-9);
  assert.equal(gap(""), 0);
  assert.equal(gap(500), gap(50));
  // A small page keeps room for its content.
  assert.equal(gap(50, { page: [200, 200] }), 50);
});

test("a custom margin can be typed in inches", () => {
  const inches = { ...DEFAULT_IMAGE_OPTIONS, margin: "custom", customMargin: "1", marginUnit: "in" };
  assert.equal(sheetFor(100, 100, true, inches).area.x, 72);
  assert.equal(convertMargin(25.4, "mm", "in"), 1);
  assert.equal(convertMargin(0.5, "in", "mm"), 12.7);
  assert.equal(convertMargin(9, "in", "mm"), 50);
});

test("image pages can copy a PDF page's margin, and PDF pages are left alone", () => {
  const options = { ...DEFAULT_IMAGE_OPTIONS, margin: "pdf", size: "letter", orientation: "portrait" };
  const like = { page: [600, 800], inset: [0.1, 0.05] };
  for (const pages of ["keep", "all"]) {
    const { area } = sheetFor(100, 100, true, { ...options, pages }, like);
    assert.deepEqual([area.x, area.y].map(Math.round), [60, 40]);
  }
  assert.equal(sheetFor(100, 100, true, { ...options, pages: "keep" }, { page: [600, 800], inset: [0, 0] }).area.x, 0);
  assert.equal(sheetFor(600, 800, false, { ...options, pages: "match" }, { page: [600, 800] }), null);
});
