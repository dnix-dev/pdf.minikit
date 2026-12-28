/**
 * Flipping an image and turning it to any angle, for a page's picture and for an added image.
 * `flipX`, `flipY` mirror the image's own file, before it is turned.
 * A picture page keeps its shape: its quarter turns are in `rotation` and counted in `spun`
 * (see layout.js), and `tilt` is what is left over, from -45 to 45 degrees clockwise.
 */
import { rotatePages } from "./pages.js";
import { stampBox, turnedStamp } from "./stamps.js";

/** An angle brought into -179 to 180. */
export function normalAngle(degrees) {
  const around = ((degrees % 360) + 360) % 360;
  return around > 180 ? around - 360 : around;
}

/** How far a page's picture is turned by itself. */
export const pictureAngle = (page) => normalAngle((page.spun ?? 0) + (page.tilt ?? 0));

/** The page with its picture turned to `angle`, clockwise from how the page has it. */
export function turnPicture(page, angle) {
  const quarter = Math.round(angle / 90) * 90;
  const by = (((quarter - (page.spun ?? 0)) % 360) + 360) % 360;
  const [turned] = by ? rotatePages([page], new Set([page.id]), by) : [page];
  return { ...turned, spun: ((quarter % 360) + 360) % 360, tilt: angle - quarter || undefined };
}

/** The page with its picture mirrored as it is seen: `axis` "x" swaps left and right, "y" top and bottom. */
export function flipPicture(page, axis) {
  const turned = turnPicture(page, normalAngle(-pictureAngle(page)));
  // The quarter turns of the whole page stay; on a sideways page they swap which way is across.
  const sideways = (page.rotation - (page.spun ?? 0)) % 180 !== 0;
  const own = (axis === "x") !== sideways ? "flipX" : "flipY";
  return { ...turned, [own]: !page[own] };
}

/** The scale that mirrors a picture already drawn the way its page is turned. */
export function drawnFlip({ rotation, flipX, flipY }) {
  const [x, y] = [flipX ? -1 : 1, flipY ? -1 : 1];
  return rotation % 180 ? [y, x] : [x, y];
}

/** How much a `width` by `height` picture shrinks so that, tilted, it stays inside its own box. */
export function tiltFit(width, height, tilt = 0) {
  const [cos, sin] = [Math.abs(Math.cos((tilt * Math.PI) / 180)), Math.abs(Math.sin((tilt * Math.PI) / 180))];
  return Math.min(1, width / (width * cos + height * sin), height / (width * sin + height * cos));
}

/** A page's picture, lifted off as the added image `placed`, keeps its flip and tilt. */
export function liftedPicture(page, placed) {
  const [x, y] = drawnFlip(page);
  const tilt = page.tilt ?? 0;
  const fit = tiltFit(placed.width, placed.height, tilt);
  return { ...placed, width: placed.width * fit, height: placed.height * fit, flipX: x < 0, flipY: y < 0, turn: (360 - tilt) % 360, spin: (tilt + 360) % 360 };
}

/** How far an added image is turned on the page as shown. */
export const stampAngle = (stamp, viewport) => normalAngle(stampBox(stamp, viewport).angle);

export const turnStampTo = (stamp, viewport, angle) => turnedStamp(stamp, viewport, normalAngle(angle - stampAngle(stamp, viewport)));

export function flipStamp(stamp, viewport, axis) {
  const flipped = turnStampTo(stamp, viewport, normalAngle(-stampAngle(stamp, viewport)));
  const own = axis === "x" ? "flipX" : "flipY";
  return { ...flipped, [own]: !stamp[own] };
}
