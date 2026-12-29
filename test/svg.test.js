import test from "node:test";
import assert from "node:assert/strict";
import { svgSize } from "../lib/svg.js";

test("an SVG is drawn large, keeping its shape, from whatever size it states", () => {
  assert.deepEqual(svgSize("100", "50", null), { width: 2400, height: 1200, viewBox: "0 0 100 50" });
  assert.deepEqual(svgSize(null, null, "0 0 24 24"), { width: 2400, height: 2400, viewBox: "0 0 24 24" });
  // A side given as a share of the window says nothing, so the view box decides.
  assert.deepEqual(svgSize("100%", "100%", "0,0,10,20"), { width: 1200, height: 2400, viewBox: "0,0,10,20" });
  assert.equal(svgSize("210mm", "297mm", null).width, 1697);
  assert.equal(svgSize("1in", null, "0 0 1 2").viewBox, "0 0 1 2");
  assert.deepEqual(svgSize(null, null, null), { width: 2400, height: 1200, viewBox: "0 0 300 150" });
});
