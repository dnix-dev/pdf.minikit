import assert from "node:assert/strict";
import { test } from "node:test";
import { commit, createHistory, redo, undo } from "../lib/history.js";
import { DEFAULT_IMAGE_OPTIONS, layoutImage, PAGE_SIZES } from "../lib/layout.js";
import { insertPages } from "../lib/pages.js";

test("an image is centred inside the margins", () => {
  const { page, box } = layoutImage(2000, 1000, { ...DEFAULT_IMAGE_OPTIONS, margin: "small" });
  assert.deepEqual(page, [...PAGE_SIZES.a4].reverse());
  assert.ok(Math.abs(box.x - 18) < 0.01);
  assert.ok(Math.abs(box.y * 2 + box.height - page[1]) < 0.01);
});

test("original size keeps the image dimensions", () => {
  const { page } = layoutImage(400, 200, { size: "original", margin: "none" });
  assert.deepEqual(page, [300, 150]);
});

test("insert before a page, or at the end", () => {
  const list = [{ id: "a" }, { id: "b" }];
  const ids = (pages) => pages.map((page) => page.id).join("");
  assert.equal(ids(insertPages(list, [{ id: "x" }], "b")), "axb");
  assert.equal(ids(insertPages(list, [{ id: "x" }], null)), "abx");
});

test("undo and redo, and a new change drops redo", () => {
  let history = commit(createHistory(1), (value) => value + 1);
  history = undo(history);
  assert.equal(history.present, 1);
  assert.equal(redo(history).present, 2);
  assert.equal(commit(history, () => 9).future.length, 0);
});
