import test from "node:test";
import assert from "node:assert/strict";
import { hasPageText, imageMark, NO_PAGE_TEXT, pageText, pageTextSummary, placeOnPage, printable } from "../lib/page-text.js";

const widthOf = (text) => text.length * 0.5;
const page = { width: 600, height: 800 };
const rounded = (value) => Object.fromEntries(Object.entries(value).map(([key, number]) => [key, Math.round(number)]));

test("nothing is written until numbers or a watermark are asked for", () => {
  assert.deepEqual(pageText(page, { number: 1, total: 3 }, NO_PAGE_TEXT, widthOf), []);
  assert.deepEqual(pageText(page, { number: 1, total: 3 }, { ...NO_PAGE_TEXT, watermark: "   " }, widthOf), []);
});

test("page numbers sit inside the chosen edge", () => {
  const at = (numbers, ofTotal) => pageText(page, { number: 2, total: 9 }, { numbers, ofTotal }, widthOf)[0];
  assert.equal(at("bottom").text, "2");
  assert.equal(at("bottom").x, 300);
  assert.equal(at("bottom", true).text, "2 of 9");
  assert.ok(at("bottom-right").x < 600 - 24 && at("bottom-right").y === 776);
  assert.ok(at("top-right").y < 60);
});

test("a watermark runs along the diagonal and stays within it, and only drawable letters are used", () => {
  const [mark] = pageText(page, { number: 1, total: 1 }, { watermark: "CONFIDENTIAL" }, widthOf);
  assert.equal(Math.round(mark.angle), 53);
  assert.ok(mark.size * widthOf("CONFIDENTIAL") <= 750.001);
  assert.equal(printable("Café €5 — 密\n密"), "Café €5 — ? ?");
});

test("text lands in the same place on a page that a reader turns", () => {
  const item = { x: 300, y: 780, angle: 0 };
  const crop = { x: 10, y: 20, width: 600, height: 800 };
  assert.deepEqual(rounded(placeOnPage(item, 100, crop, 0)), { x: 260, y: 40, angle: 0 });
  assert.deepEqual(rounded(placeOnPage(item, 100, crop, 180)), { x: 360, y: 800, angle: 180 });
  // Turned a quarter, the page is seen 800 wide and 600 tall.
  const sideways = { x: 400, y: 580, angle: 0 };
  assert.deepEqual(rounded(placeOnPage(sideways, 100, crop, 90)), { x: 590, y: 370, angle: 90 });
  assert.deepEqual(rounded(placeOnPage(sideways, 100, crop, 270)), { x: 30, y: 470, angle: 270 });
});

test("a watermark image sits in the middle, within its share of the page, in its own shape", () => {
  const settings = { ...NO_PAGE_TEXT, image: { width: 400, height: 100 } };
  assert.equal(hasPageText(NO_PAGE_TEXT), false);
  assert.equal(hasPageText(settings), true);
  assert.deepEqual(imageMark(page, settings), { x: 150, y: 362.5, width: 300, height: 75, opacity: 0.25 });
  assert.equal(imageMark(page, NO_PAGE_TEXT), null);
});

test("the shut section says what is set in one line", () => {
  assert.equal(pageTextSummary(NO_PAGE_TEXT, 5), "None");
  assert.equal(pageTextSummary({ numbers: "bottom-right", ofTotal: true, watermark: " Confidential " }, 5), "Bottom right · 1 of 5 · “Confidential”");
  assert.equal(pageTextSummary({ numbers: "none", ofTotal: true, watermark: "", image: {} }, 5), "Image");
});
