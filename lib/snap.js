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

/** Only the right and bottom sides move. Unless `free`, the shape is kept. */
export function snapResize(box, guides, free) {
  const x = nearest(guides.x.edges.map((line) => [box.left + box.width, line]));
  const y = nearest(guides.y.edges.map((line) => [box.top + box.height, line]));
  if (free) {
    return {
      box: { ...box, width: box.width + (x?.by ?? 0), height: box.height + (y?.by ?? 0) },
      hit: { x: x?.line, y: y?.line },
    };
  }
  // One side decides the size, so the nearer line wins.
  const across = x && (!y || Math.abs(x.by) <= Math.abs(y.by));
  if (!across && !y) return { box, hit: {} };
  const factor = across ? (box.width + x.by) / box.width : (box.height + y.by) / box.height;
  return {
    box: { ...box, width: box.width * factor, height: box.height * factor },
    hit: across ? { x: x.line } : { y: y.line },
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
