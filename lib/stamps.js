import { readableImage } from "./image-types.js";

/**
 * Images added on top of a PDF page. A stamp is kept in the page's own PDF coordinates,
 * so it stays with the text through rotation, margins and resizing:
 * `cx`, `cy` its centre, `width`, `height` in points, and `turn` the page's rotation when
 * it was placed, which is the way up it was seen.
 */

const LONGEST = 2000;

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
    id: crypto.randomUUID(),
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
  const [width, height] = angle % 180 ? [size[1], size[0]] : size;
  return { left: x - width / 2, top: y - height / 2, width, height, angle, size };
}

/** Paints stamps over a rendered page. */
export async function paintStamps(canvas, viewport, stamps) {
  const context = canvas.getContext("2d");
  for (const stamp of stamps) {
    const bitmap = await createImageBitmap(stamp.file, { imageOrientation: "from-image" });
    const { left, top, width, height, angle, size } = stampBox(stamp, viewport);
    context.save();
    context.setTransform(1, 0, 0, 1, left + width / 2, top + height / 2);
    context.rotate((angle * Math.PI) / 180);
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
