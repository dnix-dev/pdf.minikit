/**
 * Finds text in the items pdf.js returns for one page. A match can run across several
 * items, so each result lists the slice of every item it touches.
 */
export function findMatches(items, query) {
  const needle = query.toLowerCase();
  if (!needle) return [];

  let text = "";
  const spans = [];
  for (const item of items) {
    // Lower-casing can change the length of a few characters, which would shift every offset.
    const lower = item.str.toLowerCase();
    const str = lower.length === item.str.length ? lower : item.str;
    spans.push({ item, start: text.length, end: text.length + str.length });
    text += item.hasEOL ? `${str} ` : str;
  }

  const matches = [];
  for (let at = text.indexOf(needle); at >= 0; at = text.indexOf(needle, at + needle.length)) {
    const end = at + needle.length;
    matches.push(
      spans
        .filter((span) => span.start < end && span.end > at)
        .map((span) => ({
          item: span.item,
          from: Math.max(0, at - span.start),
          to: Math.min(span.end, end) - span.start,
        })),
    );
  }
  return matches;
}

/**
 * The box around part of a text item, in PDF coordinates: [x1, y1, x2, y2].
 * `measure` returns the relative width of a string.
 */
export function matchBox({ item, from, to }, measure) {
  const [a, b, c, d, x, y] = item.transform;
  const along = Math.hypot(a, b) || 1;
  const up = Math.hypot(c, d) || 1;
  const full = measure(item.str) || 1;
  const offsets = [from, to].map((end) => (measure(item.str.slice(0, end)) / full) * item.width);
  // A little below the baseline, so descenders are covered.
  const heights = [-0.2 * item.height, 0.9 * item.height];
  const corners = offsets.flatMap((s) =>
    heights.map((h) => [x + (a / along) * s + (c / up) * h, y + (b / along) * s + (d / up) * h]),
  );
  const xs = corners.map((corner) => corner[0]);
  const ys = corners.map((corner) => corner[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
