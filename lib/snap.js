/**
 * Snapping a dragged box to guide lines. `guides` is `{ x, y }`, each with `edges` (page
 * and margin lines, which the box's sides catch on) and `center` (which its middle does).
 */

const REACH = 7;

/** The closest catch within reach: how far to move, and the line caught. */
function nearest(points) {
  let best = null;
  for (const [point, line] of points) {
    const by = line - point;
    if (Math.abs(by) <= REACH && (!best || Math.abs(by) < Math.abs(best.by))) best = { by, line };
  }
  return best;
}

const sides = (start, size, { edges, center }) => [
  ...edges.flatMap((line) => [[start, line], [start + size, line]]),
  [start + size / 2, center],
];

export function snapMove(box, guides) {
  const x = nearest(sides(box.left, box.width, guides.x));
  const y = nearest(sides(box.top, box.height, guides.y));
  return {
    box: { ...box, left: box.left + (x?.by ?? 0), top: box.top + (y?.by ?? 0) },
    hit: { x: x?.line, y: y?.line },
  };
}

const clamp = (value, low, high) => Math.min(Math.max(value, low), high);
const SMALLEST = 32;

/** Where a side of length `size` starts after becoming `next`, pulled from its `way` end. */
const startAfter = (start, size, next, way) => start + (way > 0 ? 0 : way < 0 ? size - next : (size - next) / 2);

/**
 * `box` after its handle towards `[across, down]` (each -1, 0 or 1) moved by `dx`, `dy`.
 * The opposite side or corner stays put, inside `bounds`. Unless `free`, the shape is
 * kept, and a side handle then grows the box evenly about that side's middle.
 */
export function resizeBox(box, bounds, [across, down], dx, dy, free) {
  const { left, top, width, height } = box;
  // How long a side can get without the box leaving `bounds`.
  const room = (start, size, low, length, way) =>
    way > 0 ? low + length - start : way < 0 ? start + size - low : length;
  const widest = room(left, width, bounds.left, bounds.width, across);
  const tallest = room(top, height, bounds.top, bounds.height, down);
  let wide, tall;
  if (free) {
    wide = across ? clamp(width + across * dx, Math.min(SMALLEST, widest), widest) : width;
    tall = down ? clamp(height + down * dy, Math.min(SMALLEST, tallest), tallest) : height;
  } else {
    const most = Math.min(widest, (tallest * width) / height);
    // Both as growth in width. Whichever way the pointer went furthest decides.
    const byX = across * dx;
    const byY = (down * dy * width) / height;
    wide = clamp(width + (Math.abs(byX) > Math.abs(byY) ? byX : byY), Math.min(SMALLEST, most), most);
    tall = (wide * height) / width;
  }
  // A side that grew about its middle is pushed back inside.
  const inside = (start, size, low, length) => clamp(start, low, low + length - size);
  return {
    left: inside(startAfter(left, width, wide, across), wide, bounds.left, bounds.width),
    top: inside(startAfter(top, height, tall, down), tall, bounds.top, bounds.height),
    width: wide,
    height: tall,
  };
}

/** Only the sides being dragged, towards `[across, down]`, catch. Unless `free`, the shape is kept. */
export function snapResize(box, guides, free, [across, down] = [1, 1]) {
  const { left, top, width, height } = box;
  const x = across ? nearest(guides.x.edges.map((line) => [across > 0 ? left + width : left, line])) : null;
  const y = down ? nearest(guides.y.edges.map((line) => [down > 0 ? top + height : top, line])) : null;
  const resized = (wide, tall) => ({
    left: startAfter(left, width, wide, across),
    top: startAfter(top, height, tall, down),
    width: wide,
    height: tall,
  });
  if (free) {
    return {
      box: resized(width + across * (x?.by ?? 0), height + down * (y?.by ?? 0)),
      hit: { x: x?.line, y: y?.line },
    };
  }
  // One side decides the size, so the nearer line wins.
  const sideways = x && (!y || Math.abs(x.by) <= Math.abs(y.by));
  if (!sideways && !y) return { box, hit: {} };
  const factor = sideways ? (width + across * x.by) / width : (height + down * y.by) / height;
  return {
    box: resized(width * factor, height * factor),
    hit: sideways ? { x: x.line } : { y: y.line },
  };
}

/** Guides for a page or cell, with a margin area inside it. */
export const guidesFor = (bounds, area) => ({
  x: {
    edges: [bounds.left, bounds.left + bounds.width, area.left, area.left + area.width],
    center: bounds.left + bounds.width / 2,
  },
  y: {
    edges: [bounds.top, bounds.top + bounds.height, area.top, area.top + area.height],
    center: bounds.top + bounds.height / 2,
  },
});
