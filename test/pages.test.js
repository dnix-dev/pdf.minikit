import assert from "node:assert/strict";
import { test } from "node:test";
import { pdfName, splitBaseName } from "../lib/names.js";
import { deletePages, movePage, pagesOf, rotatePages, select } from "../lib/pages.js";
import { parseRanges } from "../lib/ranges.js";

const pages = pagesOf({ id: "a", pageCount: 4 });
const ids = (list) => list.map((page) => page.index);

test("ranges become one group per file", () => {
  assert.deepEqual(parseRanges("1-3, 4", 4), [[0, 1, 2], [3]]);
  for (const bad of ["", "0-2", "3-1", "2-9", "a"]) assert.throws(() => parseRanges(bad, 4));
});

test("move, rotate and delete", () => {
  assert.deepEqual(ids(movePage(pages, "a:3", "a:0")), [3, 0, 1, 2]);
  assert.deepEqual(ids(deletePages(pages, new Set(["a:1"]))), [0, 2, 3]);
  assert.equal(rotatePages(pages, new Set(["a:0"]), -90)[0].rotation, 270);
});

test("shift selects a run and ctrl toggles", () => {
  const run = select(pages, new Set(["a:0"]), "a:2", "a:0", { range: true });
  assert.deepEqual([...run], ["a:0", "a:1", "a:2"]);
  assert.deepEqual([...select(pages, run, "a:1", "a:0", { toggle: true })], ["a:0", "a:2"]);
});

test("file names are safe and follow the source", () => {
  assert.equal(pdfName("my/report.PDF"), "my-report.pdf");
  assert.equal(pdfName("  "), "merged.pdf");
  const files = [{ id: "a", name: "lease.pdf" }];
  assert.equal(splitBaseName(pages, files, "merged.pdf"), "lease");
});
