import assert from "node:assert/strict";
import { test } from "node:test";
import { placeNotice, stampNotice } from "../lib/notices.js";

test("a move is told apart from a resize", () => {
  // A drag saves the size it measured, which is not exactly 1.
  assert.equal(placeNotice(undefined, { cx: 0.2, scale: 1.001, stretch: 0.999 }), "Image moved");
  assert.equal(placeNotice({ scale: 1 }, { scale: 0.5 }), "Image resized");
  assert.equal(placeNotice({ scale: 0.5 }, undefined), "Position reset");
  const stamp = { width: 10, height: 10 };
  assert.equal(stampNotice([], [stamp]), "Image added");
  assert.equal(stampNotice([stamp], []), "Image removed");
  assert.equal(stampNotice([stamp], [{ ...stamp, width: 20 }]), "Image resized");
  assert.equal(stampNotice([stamp], [{ ...stamp, cx: 5 }]), "Image moved");
});
