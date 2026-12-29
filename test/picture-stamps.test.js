import assert from "node:assert/strict";
import { test } from "node:test";
import { picturePlacement } from "../lib/stamp-pdf.js";
import { pictureViewport, stampBox } from "../lib/stamps.js";

const near = (actual, wanted) => assert.ok(Math.abs(actual - wanted) < 1e-6, `${actual} is not ${wanted}`);

test("an image added on a picture is placed inside the box the picture fills", () => {
  // Centred, a quarter of the picture's width on each side. PDF y runs up from the box's bottom.
  const placed = picturePlacement({ cx: 500, cy: 500, width: 250, height: 125 }, { x: 40, y: 100, width: 400, height: 200 });
  assert.deepEqual(placed, { x: 40 + 200 - 50, y: 100 + 100 - 25, width: 100, height: 50 });
});

test("a stamp near the top left of a picture lands near the top left of its box", () => {
  const placed = picturePlacement({ cx: 100, cy: 100, width: 100, height: 100 }, { x: 0, y: 0, width: 1000, height: 500 });
  assert.deepEqual(placed, { x: 50, y: 500 - 100 * 0.5 - 50, width: 100, height: 100 });
});

test("a picture's viewport turns thousandths into pixels and back", () => {
  const view = pictureViewport(400, 200);
  assert.deepEqual(view.convertToViewportPoint(500, 500), [200, 100]);
  assert.deepEqual(view.convertToPdfPoint(200, 100), [500, 500]);
  const box = stampBox({ cx: 500, cy: 500, width: 250, height: 125, turn: 0 }, view);
  near(box.left, 150);
  near(box.top, 75);
  near(box.width, 100);
  near(box.height, 50);
  assert.equal(box.angle, 0);
});

test("a stamp keeps its shape when the picture is turned", () => {
  const stamp = { cx: 500, cy: 500, width: 200, height: 100, turn: 0 };
  const across = stampBox(stamp, pictureViewport(400, 200));
  const upright = stampBox(stamp, pictureViewport(200, 400));
  near(across.width / across.height, upright.width / upright.height);
});

test("several added images are fanned out so none hides another", async () => {
  const { fanOut } = await import("../lib/stamps.js");
  const one = { cx: 500, cy: 500, width: 200, height: 100, turn: 0 };
  const [first, second, third] = fanOut([one, one, one], true);
  assert.deepEqual(first, one);
  assert.deepEqual([second.cx, second.cy], [560, 560]);
  assert.deepEqual([third.cx, third.cy], [620, 620]);
  // On a PDF page y runs up, so stepping down is subtracting.
  const [, onPage] = fanOut([one, one], false);
  assert.deepEqual([onPage.cx, onPage.cy], [560, 440]);
});

test("an added image aligns to its page, a page margin from the edge", async () => {
  const { alignedStamp, stampSpare } = await import("../lib/stamps.js");
  const page = pictureViewport(1000, 500);
  const stamp = { cx: 500, cy: 500, width: 200, height: 100, turn: 0 };
  // The page margin, as a picture keeps it: none puts it against the edge.
  const gap = 20;
  const topLeft = alignedStamp(stamp, page, "top", "left", gap);
  near(alignedStamp(stamp, page, "top", "left").cx, 100);
  near(topLeft.cx, ((gap + 100) / 1000) * 1000);
  near(topLeft.cy, ((gap + 50) / 500) * 1000);
  assert.equal(topLeft.moves, true);
  // Centre of a centred image changes nothing, and a left-out axis is kept.
  assert.equal(alignedStamp(stamp, page, "center", "center").moves, false);
  const keptAcross = alignedStamp(stamp, page, "top", undefined, gap);
  near(keptAcross.cx, 500);
  assert.equal(stampSpare(stamp, page).x, true);
  // One as wide as the page has no room across.
  assert.equal(stampSpare({ ...stamp, width: 1000 }, page).x, false);
});

test("an added image can go behind the page and the page can come back over it", async () => {
  const { canRestack, restack } = await import("../lib/stamps.js");
  const one = [{ id: "a" }];
  // Offered with two images: a picture page's own picture counts as one, a PDF page's content does not.
  for (const id of ["a", null]) assert.equal(canRestack(one, id, true), true);
  assert.equal(canRestack(one, "a"), false);
  assert.equal(canRestack([{ id: "a" }, { id: "b" }], "a"), true);
  assert.equal(canRestack([{ id: "a", behind: true }], "a"), true);
  assert.equal(canRestack([], null, true), false);
  assert.equal(restack(one, "a", true), one);
  assert.equal(restack(one, null, false), one);

  const behind = restack(one, "a", false);
  assert.equal(behind[0].behind, true);
  assert.equal(restack(behind, null, false)[0].behind, false);
  assert.equal(restack(behind, "a", true)[0].behind, false);
  assert.equal(restack(behind, null, true), behind);
});

test("an image moved to another page keeps its place and share of the page", async () => {
  const { transferredStamp } = await import("../lib/stamps.js");
  // A quarter of a landscape picture's width, in the middle, moved to a taller one.
  const stamp = { id: "a", cx: 500, cy: 500, width: 250, height: 125, turn: 0 };
  const moved = transferredStamp(stamp, pictureViewport(400, 200), pictureViewport(300, 600));
  assert.deepEqual([moved.cx, moved.cy, moved.width, moved.height, moved.turn], [500, 500, 250, 125, 0]);
  assert.equal(moved.id, "a");
});

test("the size buttons keep an added image's shape and keep it on the page", async () => {
  const { sizedStamp } = await import("../lib/stamps.js");
  const page = pictureViewport(1000, 500);
  const corner = { cx: 900, cy: 900, width: 200, height: 100, turn: 0 };
  const larger = sizedStamp(corner, page, 1.5);
  assert.equal(larger.changes, true);
  near(larger.stamp.width, 300);
  near(larger.stamp.height, 150);
  const box = stampBox(larger.stamp, page);
  assert.ok(box.left + box.width <= page.width + 1e-6 && box.top + box.height <= page.height + 1e-6);
  near(sizedStamp(corner, page, 100).stamp.width, 1000);
  near(sizedStamp(corner, page, 0).stamp.width, 50);
  assert.equal(sizedStamp({ ...corner, cx: 500, cy: 500, width: 1000, height: 500 }, page, 1.1).changes, false);
});

test("an added image takes a typed size, about its middle and kept on the page", async () => {
  const { resizedStamp } = await import("../lib/stamps.js");
  const page = pictureViewport(1000, 500);
  const added = { cx: 500, cy: 500, width: 200, height: 100, turn: 0 };
  const box = stampBox(resizedStamp(added, page, 300, 100), page);
  near(box.width, 300);
  near(box.height, 100);
  near(box.left, 350);
  // Larger than the page is cut to it, and it is moved back on.
  const all = stampBox(resizedStamp({ ...added, cx: 950 }, page, 5000, 100), page);
  near(all.width, 1000);
  near(all.left, 0);
  // Turned a quarter, the width asked for is still the width seen.
  const turned = stampBox(resizedStamp({ ...added, turn: 90 }, page, 100, 250), page);
  near(turned.width, 100);
  near(turned.height, 250);
});

test("an added image turns by itself, stays on the page, and exports turned", async () => {
  const { turnedStamp, transferredStamp } = await import("../lib/stamps.js");
  const { picturePlacement } = await import("../lib/stamp-pdf.js");
  const page = pictureViewport(1000, 500);
  const wide = { cx: 500, cy: 500, width: 800, height: 200, turn: 0 };
  const right = turnedStamp(wide, page, 90);
  const box = stampBox(right, page);
  near(box.angle, 90);
  // On its side it is taller than the page, so it is made to fit.
  near(box.height, 500);
  near(box.width, 125);
  assert.equal(turnedStamp(right, page, -90).turn, 0);
  near(stampBox(transferredStamp(right, page, page), page).angle, 90);
  const placed = picturePlacement(right, { x: 0, y: 0, width: 1000, height: 500 });
  assert.equal(placed.rotate.angle, 270);
});

test("turning a page's picture by itself leaves the page the shape it was", async () => {
  const { sheetFor, layoutFor } = await import("../lib/layout.js");
  const { turnPicture } = await import("../lib/picture-edit.js");
  const options = { pages: "match", size: "a4", orientation: "match", margin: "none" };
  const page = turnPicture({ id: "a", rotation: 0 }, 90);
  assert.equal(page.rotation, 90);
  const before = sheetFor(600, 400, true, layoutFor({ id: "a", rotation: 0 }, options));
  // The picture as displayed after the turn is 400 by 600.
  const after = sheetFor(400, 600, true, layoutFor(page, options));
  assert.deepEqual(after.page, before.page);
  assert.ok(after.box.height > after.box.width);
  assert.ok(after.box.width <= after.page[0] && after.box.height <= after.page[1]);
  // Twice round is upright on the same page.
  const twice = turnPicture(page, 180);
  assert.deepEqual(sheetFor(600, 400, true, layoutFor(twice, options)).page, before.page);
});

test("an image added to a photo page starts within the photo's margins, also once the photo is gone", async () => {
  const { framedStamp, frameFor } = await import("../lib/stamps.js");
  // A 200 by 400 page with the photo 10 in from the sides, 40 from the top and 60 from the bottom.
  const photo = frameFor({ page: [200, 400], box: { x: 10, y: 60, width: 180, height: 300 } });
  assert.deepEqual(photo, { cx: 500, cy: 475, width: 900, height: 1500, tall: 2000 });

  // A square image fills it from side to side, in the middle, and stays square.
  const square = framedStamp({ id: "a", width: 350, height: 350 }, photo);
  assert.deepEqual([square.cx, square.cy, square.width, square.height].map(Math.round), [500, 475, 900, 900]);

  // On the blank page left behind, the remembered space is used while the page keeps its shape.
  const blank = { page: [200, 400], box: { x: 10, y: 10, width: 180, height: 380 } };
  assert.equal(frameFor(blank, photo, true), photo);
  assert.equal(frameFor({ page: [400, 200], box: blank.box }, photo, true).tall, 500);
  // A page with its own picture goes by that picture, whatever was remembered.
  assert.equal(frameFor(blank, photo).height, 1900);
});

test("aligning an added image on a photo page keeps the photo's own side and end margins", async () => {
  const { alignedStamp, pictureViewport } = await import("../lib/stamps.js");
  const view = pictureViewport(400, 200);
  const stamp = { id: "a", cx: 500, cy: 500, width: 100, height: 50, turn: 0 };
  // The image is 40 by 20 there; 80 in from the side and 10 from the top.
  const at = alignedStamp(stamp, view, "top", "left", [80, 10]);
  assert.deepEqual(view.convertToViewportPoint(at.cx, at.cy).map(Math.round), [100, 20]);
});
