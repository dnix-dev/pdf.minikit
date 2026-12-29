import test from "node:test";
import assert from "node:assert/strict";

test("a picture turns to any angle on a page that keeps its shape", async () => {
  const { turnPicture, pictureAngle, tiltFit } = await import("../lib/picture-edit.js");
  const page = { id: "a", rotation: 0 };
  const small = turnPicture(page, 30);
  assert.deepEqual([small.rotation, small.spun, small.tilt, pictureAngle(small)], [0, 0, 30, 30]);
  const far = turnPicture(small, 100);
  assert.deepEqual([far.rotation, far.spun, far.tilt, pictureAngle(far)], [90, 90, 10, 100]);
  const back = turnPicture(far, 0);
  assert.deepEqual([back.rotation, back.spun, back.tilt], [0, 0, undefined]);
  assert.equal(tiltFit(600, 400, 0), 1);
  assert.ok(tiltFit(600, 400, 30) < 1);
});

test("flipping mirrors what is seen, however the image is turned", async () => {
  const { flipPicture, drawnFlip, flipStamp, stampAngle, turnStampTo } = await import("../lib/picture-edit.js");
  const { pictureViewport } = await import("../lib/stamps.js");
  const { stampPlacement } = await import("../lib/stamp-pdf.js");
  // Upright: across is across. On a page turned sideways, across is the image's own down.
  assert.equal(flipPicture({ id: "a", rotation: 0 }, "x").flipX, true);
  const side = flipPicture({ id: "a", rotation: 90 }, "x");
  assert.equal(side.flipY, true);
  assert.deepEqual(drawnFlip(side), [-1, 1]);
  assert.equal(flipPicture({ id: "a", rotation: 0, tilt: 20 }, "x").tilt, -20);

  const view = pictureViewport(1000, 1000);
  const stamp = turnStampTo({ id: "a", cx: 500, cy: 500, width: 200, height: 100, turn: 0 }, view, 30);
  assert.equal(stampAngle(stamp, view), 30);
  const flipped = flipStamp(stamp, view, "x");
  assert.deepEqual([stampAngle(flipped, view), flipped.flipX], [-30, true]);
  // Mirrored, the image still covers the same middle.
  const placed = stampPlacement({ cx: 50, cy: 50, width: 20, height: 10, turn: 0, flipX: true });
  assert.deepEqual([placed.x, placed.y, placed.width, placed.height], [60, 45, -20, 10]);
});
