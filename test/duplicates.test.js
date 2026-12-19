import assert from "node:assert/strict";
import { test } from "node:test";
import { findDuplicate } from "../lib/duplicates.js";

test("finds the same content under any name, among PDFs and images", async () => {
  const pdf = { name: "a.pdf", size: 3, bytes: new Uint8Array([1, 2, 3]) };
  const image = { name: "b.png", size: 2, file: new Blob([new Uint8Array([4, 5])]) };
  const blob = (...bytes) => new Blob([new Uint8Array(bytes)]);
  assert.equal(await findDuplicate(blob(1, 2, 3), [image, pdf]), pdf);
  assert.equal(await findDuplicate(blob(4, 5), [pdf, image]), image);
  assert.equal(await findDuplicate(blob(1, 2, 4), [pdf, image]), null);
  assert.equal(await findDuplicate(blob(1), []), null);
});
