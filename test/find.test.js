import assert from "node:assert/strict";
import { test } from "node:test";
import { findMatches, matchBox } from "../lib/find.js";

const item = (str, extra) => ({ str, transform: [10, 0, 0, 10, 100, 500], width: str.length * 5, height: 10, ...extra });

test("finds every match, ignoring case", () => {
  const found = findMatches([item("Total and subtotal")], "TOTAL");
  assert.deepEqual(found.map(([part]) => [part.from, part.to]), [[0, 5], [13, 18]]);
});

test("a match can span items and line ends", () => {
  const [split] = findMatches([item("inv"), item("oice")], "invoice");
  assert.deepEqual(split.map((part) => [part.from, part.to]), [[0, 3], [0, 4]]);
  const [wrapped] = findMatches([item("grand", { hasEOL: true }), item("total")], "grand total");
  assert.equal(wrapped.length, 2);
});

test("an empty or absent query matches nothing", () => {
  assert.deepEqual(findMatches([item("abc")], ""), []);
  assert.deepEqual(findMatches([item("abc")], "z"), []);
});

test("boxes the matched part of an item", () => {
  const box = matchBox({ item: item("abcd"), from: 1, to: 3 }, (text) => text.length);
  assert.deepEqual(box, [105, 498, 115, 509]);
});
