import assert from "node:assert/strict";
import { test } from "node:test";
import { guidesFor, resizeBox, snapMove, snapResize } from "../lib/snap.js";

const guides = guidesFor({ left: 0, top: 0, width: 200, height: 300 }, { left: 20, top: 30, width: 160, height: 240 });
const box = (left, top, width = 50, height = 50) => ({ left, top, width, height });

test("a moved box catches on a margin line with either side, or centres", () => {
  assert.deepEqual(snapMove(box(23, 100), guides).box, box(20, 100));
  assert.deepEqual(snapMove(box(127, 100), guides).box, box(130, 100));
  assert.deepEqual(snapMove(box(72, 122), guides), { box: box(75, 125), hit: { x: 100, y: 150 } });
  assert.deepEqual(snapMove(box(50, 70), guides).box, box(50, 70));
});

test("resizing snaps the far sides, keeping the shape unless free", () => {
  assert.deepEqual(snapResize(box(20, 30, 156, 156), guides).box, box(20, 30, 160, 160));
  assert.deepEqual(snapResize(box(20, 30, 156, 237), guides, true).box, box(20, 30, 160, 240));
  assert.deepEqual(snapResize(box(20, 30, 90, 90), guides).hit, {});
});

const page = { left: 0, top: 0, width: 200, height: 300 };

test("every handle leaves the opposite side where it is", () => {
  const from = box(50, 100, 80, 40);
  assert.deepEqual(resizeBox(from, page, [1, 1], 40, 0), box(50, 100, 120, 60));
  assert.deepEqual(resizeBox(from, page, [-1, -1], -40, 0), box(10, 80, 120, 60));
  assert.deepEqual(resizeBox(from, page, [-1, 0], -20, 5, true), box(30, 100, 100, 40));
  assert.deepEqual(resizeBox(from, page, [0, -1], 5, -20, true), box(50, 80, 80, 60));
  // Keeping the shape, a side handle grows evenly to either side.
  assert.deepEqual(resizeBox(from, page, [0, 1], 0, 20), box(30, 100, 120, 60));
  // The box stays on the page, also when it already touches an edge.
  assert.deepEqual(resizeBox(from, page, [-1, 0], -500, 0, true), box(0, 100, 130, 40));
  assert.deepEqual(resizeBox(box(0, 100, 80, 40), page, [0, 1], 0, 20), box(0, 100, 120, 60));
});

test("resizing from the left or top snaps those sides", () => {
  assert.deepEqual(snapResize(box(23, 33, 100, 100), guides, true, [-1, -1]).box, box(20, 30, 103, 103));
  assert.deepEqual(snapResize(box(23, 100, 100, 50), guides, false, [-1, 0]).box, box(20, 99.25, 103, 51.5));
});
