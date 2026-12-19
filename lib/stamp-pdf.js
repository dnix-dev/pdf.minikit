import { degrees } from "pdf-lib";

/** pdf-lib turns an image about its lower left corner, so that corner is worked out. */
export function stampPlacement({ cx, cy, width, height, turn }) {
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
