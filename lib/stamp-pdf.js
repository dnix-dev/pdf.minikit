import { degrees } from "pdf-lib";

/** pdf-lib turns an image about its lower left corner, so that corner is worked out. */
export function stampPlacement({ cx, cy, width: across, height: down, turn, flipX, flipY }) {
  // A negative size mirrors the image; the corner follows from it.
  const [width, height] = [flipX ? -across : across, flipY ? -down : down];
  const angle = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return {
    x: cx - (width / 2) * cos + (height / 2) * sin,
    y: cy - (width / 2) * sin - (height / 2) * cos,
    width,
    height,
    rotate: degrees(turn),
  };
}

/** Where a picture's stamp goes, inside the box of its output page (or any box it is measured against). */
export function picturePlacement({ cx, cy, width, height, turn = 0, flipX, flipY }, box) {
  // Both sizes are in thousandths of the box's width, so the image keeps its shape.
  const [w, h] = [(width / 1000) * box.width, (height / 1000) * box.width];
  const [x, y] = [box.x + (cx / 1000) * box.width, box.y + box.height - (cy / 1000) * box.height];
  if (turn || flipX || flipY) return stampPlacement({ cx: x, cy: y, width: w, height: h, turn, flipX, flipY });
  return { x: x - w / 2, y: y - h / 2, width: w, height: h };
}
