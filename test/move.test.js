import assert from "node:assert/strict";
import { test } from "node:test";
import { moveTo } from "../lib/pages.js";

const pages = Array.from({ length: 600 }, (_, i) => ({ id: `${i + 1}` }));
const pdf = () => false;
const numberOf = (list, id) => list.findIndex((page) => page.id === id) + 1;

test("a page is sent to a page number, forwards or back", () => {
  const later = moveTo(pages, pdf, "1", new Set(["30"]), 500);
  assert.equal(numberOf(later, "30"), 500);
  assert.equal(numberOf(later, "31"), 30);
  assert.equal(later.length, 600);
  assert.equal(numberOf(moveTo(pages, pdf, "1", new Set(["500"]), 30), "500"), 30);
});

test("several pages arrive together, and stop at the end", () => {
  const moved = moveTo(pages, pdf, "1", new Set(["2", "9"]), 600);
  assert.deepEqual(moved.slice(-2).map((page) => page.id), ["2", "9"]);
  assert.equal(moveTo(pages, pdf, "1", new Set(["5"]), 5), pages);
});

test("images sharing a page move together", () => {
  const images = ["a", "b", "c", "d"].map((id) => ({ id }));
  const moved = moveTo(images, () => true, "2", new Set(["b"]), 2);
  assert.deepEqual(moved.map((page) => page.id), ["c", "d", "a", "b"]);
});
