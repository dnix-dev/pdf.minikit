/**
 * DNG is a TIFF holding raw sensor data, which browsers cannot draw. Cameras
 * also store a finished JPEG preview inside it, and that is what gets used.
 */

const TAG = {
  compression: 259,
  photometric: 262,
  stripOffsets: 273,
  orientation: 274,
  stripByteCounts: 279,
  subIfds: 330,
  jpegOffset: 513,
  jpegLength: 514,
};

// SHORT, LONG and IFD are the only value types these tags use.
const TYPE_SIZE = { 3: 2, 4: 4, 13: 4 };

/** Every image directory in the file, as maps of tag to numbers. */
function directories(view) {
  const little = view.getUint16(0) === 0x4949;
  if ((!little && view.getUint16(0) !== 0x4d4d) || view.getUint16(2, little) !== 42) return [];
  const u16 = (at) => view.getUint16(at, little);
  const u32 = (at) => view.getUint32(at, little);
  const wanted = new Set(Object.values(TAG));
  const found = [];
  const queue = [u32(4)];
  const seen = new Set();

  while (queue.length && found.length < 64) {
    const start = queue.shift();
    if (!start || seen.has(start) || start + 2 > view.byteLength) continue;
    seen.add(start);
    const count = u16(start);
    const end = start + 2 + count * 12;
    if (end > view.byteLength) continue;

    const tags = {};
    for (let entry = start + 2; entry < end; entry += 12) {
      const tag = u16(entry);
      const size = TYPE_SIZE[u16(entry + 2)];
      const length = u32(entry + 4);
      if (!wanted.has(tag) || !size) continue;
      // Values that fit in four bytes are stored in place of their offset.
      const at = size * length <= 4 ? entry + 8 : u32(entry + 8);
      if (at + size * length > view.byteLength) continue;
      tags[tag] = Array.from({ length }, (_, i) => (size === 2 ? u16(at + i * 2) : u32(at + i * 4)));
    }
    found.push(tags);
    queue.push(...(tags[TAG.subIfds] ?? []));
    if (end + 4 <= view.byteLength) queue.push(u32(end));
  }
  return found;
}

/** The pixel size of a JPEG a browser can draw, or null. Raw data is often lossless JPEG. */
function jpegSize(bytes) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  for (let at = 2; at + 9 <= bytes.length && bytes[at] === 0xff; ) {
    const marker = bytes[at + 1];
    // Baseline, extended and progressive, 8 bits only.
    if (marker >= 0xc0 && marker <= 0xc2) {
      if (bytes[at + 4] !== 8) return null;
      return { height: (bytes[at + 5] << 8) | bytes[at + 6], width: (bytes[at + 7] << 8) | bytes[at + 8] };
    }
    if ((marker >= 0xc3 && marker <= 0xcf && marker !== 0xc4) || marker === 0xda) return null;
    at += 2 + ((bytes[at + 2] << 8) | bytes[at + 3]);
  }
  return null;
}

/** The candidate JPEG stored by one directory, or null. */
function jpegOf(bytes, tags) {
  // Colour filter array and linear raw data are not pictures.
  const photometric = tags[TAG.photometric]?.[0];
  if (photometric === 32803 || photometric === 34892) return null;

  let offsets = tags[TAG.jpegOffset];
  let lengths = tags[TAG.jpegLength];
  if (!offsets && [6, 7].includes(tags[TAG.compression]?.[0])) {
    offsets = tags[TAG.stripOffsets];
    lengths = tags[TAG.stripByteCounts];
  }
  if (!offsets || offsets.length !== lengths?.length) return null;

  const parts = offsets.map((offset, i) => bytes.subarray(offset, offset + lengths[i]));
  if (parts.length === 1) return parts[0];
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  parts.reduce((at, part) => (joined.set(part, at), at + part.length), 0);
  return joined;
}

/**
 * Replaces the JPEG's Exif block with one that only says which way is up,
 * because the DNG records that outside the preview.
 */
function withOrientation(jpeg, orientation) {
  const exif = new Uint8Array([
    0xff, 0xe1, 0x00, 0x22, // APP1, 34 bytes
    0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // "Exif"
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF header
    0x00, 0x01, // one entry: orientation
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, // no further directory
  ]);
  const parts = [jpeg.subarray(0, 2), exif];
  let at = 2;
  while (at + 4 <= jpeg.length && jpeg[at] === 0xff && jpeg[at + 1] !== 0xda) {
    const next = at + 2 + ((jpeg[at + 2] << 8) | jpeg[at + 3]);
    const isExif = jpeg[at + 1] === 0xe1 && String.fromCharCode(...jpeg.subarray(at + 4, at + 8)) === "Exif";
    if (!isExif) parts.push(jpeg.subarray(at, next));
    at = next;
  }
  parts.push(jpeg.subarray(at));
  return new Blob(parts, { type: "image/jpeg" });
}

/**
 * The largest preview in a DNG, upright when drawn.
 * @param {ArrayBuffer} buffer
 * @returns {Blob | null}
 */
export function dngPreview(buffer) {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 8) return null;
  const all = directories(new DataView(buffer));

  let best = null;
  let area = 0;
  for (const tags of all) {
    const jpeg = jpegOf(bytes, tags);
    const size = jpeg && jpegSize(jpeg);
    if (size && size.width * size.height > area) {
      best = jpeg;
      area = size.width * size.height;
    }
  }
  if (!best) return null;

  // The first directory's orientation applies to the whole file.
  const orientation = all[0][TAG.orientation]?.[0];
  return orientation >= 1 && orientation <= 8 ? withOrientation(best, orientation) : new Blob([best], { type: "image/jpeg" });
}
