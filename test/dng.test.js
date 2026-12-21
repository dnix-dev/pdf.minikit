import assert from "node:assert/strict";
import { test } from "node:test";
import { dngPreview } from "../lib/dng.js";

// Only the markers that are read: start, frame header with the size, scan, end.
const jpeg = (width, height, marker = 0xc0) =>
  [0xff, 0xd8, 0xff, marker, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0, 0xff, 0xda, 0, 2, 0xff, 0xd9];

/** A little-endian TIFF with a small preview in the first directory and others below it. */
function dng(subImages, orientation = 6) {
  const bytes = new Uint8Array(2000);
  const view = new DataView(bytes.buffer);
  bytes.set([0x49, 0x49, 42, 0]);
  view.setUint32(4, 8, true);
  const directory = (at, entries) => {
    view.setUint16(at, entries.length, true);
    entries.forEach(([tag, type, count, value], i) => {
      const entry = at + 2 + i * 12;
      view.setUint16(entry, tag, true);
      view.setUint16(entry + 2, type, true);
      view.setUint32(entry + 4, count, true);
      view.setUint32(entry + 8, value, true);
    });
  };
  const image = (at, data, photometric, offset) => {
    bytes.set(data, offset);
    return [[259, 3, 1, 7], [262, 3, 1, photometric], [273, 4, 1, offset], [279, 4, 1, data.length]];
  };

  const offsets = subImages.map((_, i) => 200 + i * 100);
  offsets.forEach((offset, i) => view.setUint32(150 + i * 4, offset, true));
  directory(8, [
    ...image(8, jpeg(160, 120), 6, 1000),
    [274, 3, 1, orientation],
    [330, 4, offsets.length, offsets.length === 1 ? offsets[0] : 150],
  ]);
  subImages.forEach(([data, photometric], i) => directory(offsets[i], image(offsets[i], data, photometric, 1100 + i * 100)));
  return bytes.buffer;
}

const read = async (blob) => new Uint8Array(await blob.arrayBuffer());
/** The frame size, found after whatever was inserted before it. */
const widthOf = (bytes) => {
  const at = bytes.findIndex((byte, i) => byte === 0xff && bytes[i + 1] === 0xc0);
  return (bytes[at + 7] << 8) | bytes[at + 8];
};

test("takes the largest preview, never the raw data", async () => {
  const blob = dngPreview(dng([[jpeg(8000, 6000, 0xc3), 32803], [jpeg(4000, 3000), 6]]));
  assert.equal(blob.type, "image/jpeg");
  assert.equal(widthOf(await read(blob)), 4000);
});

test("falls back to a small preview, and records which way is up", async () => {
  const bytes = await read(dngPreview(dng([[jpeg(8000, 6000, 0xc3), 32803]], 8)));
  assert.equal(widthOf(bytes), 160);
  assert.deepEqual([...bytes.slice(0, 4)], [0xff, 0xd8, 0xff, 0xe1]);
  assert.equal(bytes[31], 8);
});

test("returns nothing for files that are not a DNG", () => {
  assert.equal(dngPreview(new ArrayBuffer(0)), null);
  assert.equal(dngPreview(new Uint8Array(jpeg(10, 10)).buffer), null);
});
