import { readableImage } from "./image-types.js";
import { newId } from "./ids.js";

/**
 * Images added on top of a PDF page. A stamp is kept in the page's own PDF coordinates,
 * so it stays with the text through rotation, margins and resizing:
 * `cx`, `cy` its centre, `width`, `height` in points, and `turn` the page's rotation when
 * it was placed, which is the way up it was seen.
 *
 * On a picture (an image file that is itself a page) a stamp is kept in thousandths of the
 * output page it is on, so it is its own thing, not tied to the picture: `cx` runs from 0 to
 * 1000 across the page and `cy` down it, and `width` and `height` are both in thousandths of
 * the page's width, so the image keeps its shape. `turn` is 0.
 */

const LONGEST = 2000;

/** A stand-in for a pdf.js viewport over a picture shown `width` by `height` pixels. */
export function pictureViewport(width, height) {
  const [across, down] = [Math.max(1, width), Math.max(1, height)];
  return {
    width: across,
    height: down,
    scale: across / 1000,
    rotation: 0,
    convertToViewportPoint: (x, y) => [(x * across) / 1000, (y * down) / 1000],
    convertToPdfPoint: (x, y) => [(x * 1000) / across, (y * 1000) / down],
  };
}

/**
 * Where an added image sits in the stack of a page: the images marked `behind`, then the
 * page itself (a picture, or a PDF page's content), then the rest, each group in the order
 * of the list, the last on top.
 */
const PAGE = "page";
const stackOf = (stamps) => [...stamps.filter((stamp) => stamp.behind).map((stamp) => stamp.id), PAGE, ...stamps.filter((stamp) => !stamp.behind).map((stamp) => stamp.id)];

/**
 * Whether a button for `id` (null for the page itself) is on offer: only with two or more images on the page, a picture
 * page's own picture being one of them. An image left behind the page can always be asked, to bring it back.
 */
export function canRestack(stamps, id, onPicture = false) {
  const images = stamps.length + (onPicture ? 1 : 0);
  return (images > 1 || stamps.some((stamp) => stamp.behind)) && stackOf(stamps).includes(id ?? PAGE);
}

/** The images after `id` (null for the page itself) went to the front or the back of the stack. One already at that end stays as it is. */
export function restack(stamps, id, toFront) {
  const stack = stackOf(stamps);
  const at = stack.indexOf(id ?? PAGE);
  if (at < 0 || (toFront ? at === stack.length - 1 : at === 0)) return stamps;
  // The page cannot be put in a list, so it moves by putting every image on its other side.
  if (id === null) return stamps.map((stamp) => ({ ...stamp, behind: toFront }));
  const moved = stamps.find((stamp) => stamp.id === id);
  const others = stamps.filter((stamp) => stamp.id !== id);
  return toFront ? [...others, { ...moved, behind: false }] : [{ ...moved, behind: true }, ...others];
}

/**
 * The stamp as it would be on another page, in the same place and size relative to the page,
 * and upright on it. `from` and `to` are the viewports of the two pages as shown.
 */
export function transferredStamp(stamp, from, to) {
  const { left, top, width, height, size } = stampBox(stamp, from);
  // Its width across the source page, whichever way up the image was turned there.
  const across = (size[0] / from.width) * to.width;
  const [cx, cy] = to.convertToPdfPoint(((left + width / 2) / from.width) * to.width, ((top + height / 2) / from.height) * to.height);
  const wide = across / to.scale;
  return { ...stamp, cx, cy, width: wide, height: (wide * stamp.height) / stamp.width, turn: (to.rotation - (stamp.spin ?? 0) + 360) % 360 };
}

/** A white picture `width` by `height` pixels, to stand where a picture was taken away from its page. */
export async function blankPicture(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = canvas.height = 0;
  return new File([blob], "Blank page.png", { type: "image/png" });
}

/** The picture turned by the page's rotation, so that it can be put on another page as it is shown. */
export async function turnedPicture(file, rotation) {
  if (!rotation) return file;
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const sideways = rotation % 180 !== 0;
  const canvas = document.createElement("canvas");
  canvas.width = sideways ? bitmap.height : bitmap.width;
  canvas.height = sideways ? bitmap.width : bitmap.height;
  const context = canvas.getContext("2d");
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  bitmap.close();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("The image is too large to process.");
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".png", { type: "image/png" });
}

/**
 * The space a photo page's own picture takes, as an added image is kept, so that another image can start with the same
 * margins. `sheet` is the page as laid out. A blank page left by taking its picture away has the space it `kept`, for as
 * long as the page is still that shape.
 */
export function frameFor({ page: [width, height], box }, kept, blank = false) {
  const tall = (height / width) * 1000;
  if (blank && kept && Math.abs(kept.tall - tall) < 5) return kept;
  return {
    cx: ((box.x + box.width / 2) / width) * 1000,
    cy: (1 - (box.y + box.height / 2) / height) * 1000,
    width: (box.width / width) * 1000,
    height: (box.height / width) * 1000,
    tall,
  };
}

/** The stamp as large as fits in `frame` without changing its shape, in the middle of it. */
export function framedStamp(stamp, frame) {
  const by = Math.min(frame.width / stamp.width, frame.height / stamp.height);
  return { ...stamp, cx: frame.cx, cy: frame.cy, width: stamp.width * by, height: stamp.height * by };
}

/** A new stamp from a picked file, on an output page of `width` by `height`. */
export async function stampForPicture(picked, width, height) {
  const file = await readableImage(picked);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const stamp = newStamp(file, bitmap, pictureViewport(width, height));
  bitmap.close();
  return stamp;
}

/**
 * How far from the page's sides, and from its top and bottom, an added image sits when aligned. `margin` is the page
 * margin, or on a photo page the two gaps its own picture keeps, which are used as they are.
 */
const edgeGaps = (viewport, margin) =>
  Array.isArray(margin) ? margin : Array(2).fill(Math.min(margin, Math.min(viewport.width, viewport.height) / 4));

/** Whether an added image has any room to move across and down its page, past its edge gaps. */
export function stampSpare(stamp, viewport, margin = 0) {
  const box = stampBox(stamp, viewport);
  const [side, end] = edgeGaps(viewport, margin);
  return { x: viewport.width - box.width - 2 * side > 0.5, y: viewport.height - box.height - 2 * end > 0.5 };
}

/**
 * Where an added image goes when aligned: `row` is top, center or bottom and `column` left,
 * center or right, or left out to keep that way as it is. `moves` says whether it would shift.
 */
export function alignedStamp(stamp, viewport, row, column, margin = 0) {
  const box = stampBox(stamp, viewport);
  const [side, end] = edgeGaps(viewport, margin);
  const left =
    column === "left" ? side : column === "right" ? viewport.width - box.width - side : column === "center" ? (viewport.width - box.width) / 2 : box.left;
  const top =
    row === "top" ? end : row === "bottom" ? viewport.height - box.height - end : row === "center" ? (viewport.height - box.height) / 2 : box.top;
  const [cx, cy] = viewport.convertToPdfPoint(left + box.width / 2, top + box.height / 2);
  return { cx, cy, moves: Math.abs(left - box.left) > 0.5 || Math.abs(top - box.top) > 0.5 };
}

/** How narrow, as a share of the page, the size buttons will make an added image. */
const NARROWEST = 0.05;

/**
 * The stamp `factor` times its size about its middle, no larger than the page and kept on it.
 * `changes` says whether it would differ.
 */
export function sizedStamp(stamp, viewport, factor) {
  const box = stampBox(stamp, viewport);
  const most = Math.min(viewport.width / box.width, viewport.height / box.height);
  const least = Math.min(1, (viewport.width * NARROWEST) / box.width);
  const by = Math.max(Math.min(factor, Math.max(1, most)), least);
  const [width, height] = [box.width * by, box.height * by];
  const middle = (start, size, length) => Math.min(Math.max(start, size / 2), length - size / 2);
  const [cx, cy] = viewport.convertToPdfPoint(
    middle(box.left + box.width / 2, width, viewport.width),
    middle(box.top + box.height / 2, height, viewport.height),
  );
  // Under a hundredth is not worth a step of Undo.
  return { stamp: { ...stamp, cx, cy, width: stamp.width * by, height: stamp.height * by }, changes: Math.abs(width - box.width) > box.width * 0.01 };
}

/**
 * The stamp with its box `width` by `height`, in the viewport's units, about its middle and kept on the page. A side
 * longer than the page is cut to it. A tilted one keeps its shape, and follows the width.
 */
export function resizedStamp(stamp, viewport, width, height) {
  const box = stampBox(stamp, viewport);
  const tilted = box.angle % 90 !== 0;
  const by = (wanted, now, most) => Math.min(Math.max(wanted, viewport.width * 0.01), most) / now;
  const across = tilted ? Math.min(by(width, box.width, viewport.width), viewport.height / box.height) : by(width, box.width, viewport.width);
  const down = tilted ? across : by(height, box.height, viewport.height);
  const middle = (start, size, length) => Math.min(Math.max(start, size / 2), length - size / 2);
  const [cx, cy] = viewport.convertToPdfPoint(
    middle(box.left + box.width / 2, box.width * across, viewport.width),
    middle(box.top + box.height / 2, box.height * down, viewport.height),
  );
  // On a quarter-turned stamp, the width on screen is the image's height.
  const [wider, taller] = box.angle % 180 === 90 ? [down, across] : [across, down];
  return { ...stamp, cx, cy, width: stamp.width * wider, height: stamp.height * taller };
}

/**
 * The stamp a quarter turn on, clockwise for 90 and the other way for -90, about its middle. One that would no longer
 * fit is made smaller, and it is kept on the page. `spin` remembers how far it has been turned, for a move to another page.
 */
export function turnedStamp(stamp, viewport, degrees) {
  const turned = { ...stamp, turn: (stamp.turn - degrees + 360) % 360, spin: ((stamp.spin ?? 0) + degrees + 360) % 360 };
  const box = stampBox(turned, viewport);
  const by = Math.min(1, viewport.width / box.width, viewport.height / box.height);
  const middle = (start, size, length) => Math.min(Math.max(start, size / 2), length - size / 2);
  const [cx, cy] = viewport.convertToPdfPoint(
    middle(box.left + box.width / 2, box.width * by, viewport.width),
    middle(box.top + box.height / 2, box.height * by, viewport.height),
  );
  return { ...turned, cx, cy, width: stamp.width * by, height: stamp.height * by };
}

/**
 * Several new stamps put down together would sit exactly on top of each other, so each one
 * after the first is stepped across and down. A picture's go down the page in its own
 * thousandths, a PDF page's down in points, which run upwards.
 */
export function fanOut(stamps, onPicture) {
  return stamps.map((stamp, i) => {
    const step = stamp.width * 0.3 * i;
    return { ...stamp, cx: stamp.cx + step, cy: onPicture ? stamp.cy + step : stamp.cy - step };
  });
}

/** A new stamp from a picked file, on a pdf.js page the user has turned by `rotation`. */
export async function stampFromFile(picked, pdfPage, rotation) {
  const file = await readableImage(picked);
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const stamp = newStamp(file, bitmap, pdfPage.getViewport({ scale: 1, rotation: (pdfPage.rotate + rotation) % 360 }));
  bitmap.close();
  return stamp;
}

/** A new stamp in the middle of the page as it is shown, a third of its size. */
export function newStamp(file, image, viewport) {
  const scale = Math.min((viewport.width * 0.35) / image.width, (viewport.height * 0.35) / image.height);
  const [cx, cy] = viewport.convertToPdfPoint(viewport.width / 2, viewport.height / 2);
  return {
    id: newId(),
    file,
    cx,
    cy,
    width: (image.width * scale) / viewport.scale,
    height: (image.height * scale) / viewport.scale,
    turn: viewport.rotation,
  };
}

/** Where a stamp is in a viewport: the upright box around it, and how far it is turned. */
export function stampBox(stamp, viewport) {
  const [x, y] = viewport.convertToViewportPoint(stamp.cx, stamp.cy);
  const angle = (viewport.rotation - stamp.turn + 360) % 360;
  const size = [stamp.width * viewport.scale, stamp.height * viewport.scale];
  let [width, height] = angle % 180 ? [size[1], size[0]] : size;
  // Tilted, the box is the upright one that just holds it.
  if (angle % 90) {
    const [cos, sin] = [Math.abs(Math.cos((angle * Math.PI) / 180)), Math.abs(Math.sin((angle * Math.PI) / 180))];
    [width, height] = [size[0] * cos + size[1] * sin, size[0] * sin + size[1] * cos];
  }
  return { left: x - width / 2, top: y - height / 2, width, height, angle, size };
}

/** Paints stamps over a rendered page. */
export async function paintStamps(canvas, viewport, stamps) {
  const context = canvas.getContext("2d");
  for (const stamp of stamps) {
    const bitmap = await createImageBitmap(stamp.file, { imageOrientation: "from-image" });
    const { left, top, width, height, angle, size } = stampBox(stamp, viewport);
    context.save();
    // The page is already painted white, so what goes behind it is blended in, as in the preview.
    if (stamp.behind) context.globalCompositeOperation = "multiply";
    context.setTransform(1, 0, 0, 1, left + width / 2, top + height / 2);
    context.rotate((angle * Math.PI) / 180);
    context.scale(stamp.flipX ? -1 : 1, stamp.flipY ? -1 : 1);
    context.drawImage(bitmap, -size[0] / 2, -size[1] / 2, ...size);
    context.restore();
    bitmap.close();
  }
}

/** The copy of a stamp's image that goes into the PDF. Transparency is kept. */
export async function encodeStamp(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.92));
  canvas.width = canvas.height = 0;
  if (!blob) throw new Error("The image is too large to process.");
  return { bytes: new Uint8Array(await blob.arrayBuffer()), type };
}
