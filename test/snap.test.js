import assert from "node:assert/strict";
import { test } from "node:test";
import { guidesFor, snapMove, snapResize } from "../lib/snap.js";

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
