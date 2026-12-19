// Phones cannot draw canvases much over 16 million pixels.
export const MAX_SIDE = 4000;

const QUALITY = {
  best: { maxSide: MAX_SIDE, jpeg: 0.95 },
  balanced: { maxSide: 2200, jpeg: 0.82 },
  small: { maxSide: 1500, jpeg: 0.65 },
};

/** Draws the image upright (EXIF and user rotation) on a white canvas. */
export async function drawImage(file, rotation = 0, maxSide = Infinity) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const sideways = rotation % 180 !== 0;

  const canvas = document.createElement("canvas");
  canvas.width = sideways ? height : width;
  canvas.height = sideways ? width : height;
  const context = canvas.getContext("2d");
  context.fillStyle = "white";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(bitmap, -width / 2, -height / 2, width, height);
  bitmap.close();
  return canvas;
}

export async function toBlob(canvas, type, quality) {
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
  if (!blob) throw new Error("The image is too large to process.");
  return blob;
}

/** The copy of an image that is stored in the PDF. */
export async function encodeImage(file, rotation, quality) {
  const { maxSide, jpeg } = QUALITY[quality];
  const canvas = await drawImage(file, rotation, maxSide);
  let blob;
  if (file.type === "image/jpeg") {
    blob = await toBlob(canvas, "image/jpeg", jpeg);
  } else {
    // Screenshots are often smaller as PNG, photos as JPEG.
    blob = await toBlob(canvas, "image/png");
    if (quality !== "best") {
      const other = await toBlob(canvas, "image/jpeg", jpeg);
      if (other.size < blob.size) blob = other;
    }
  }
  const image = {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    type: blob.type,
    width: canvas.width,
    height: canvas.height,
  };
  canvas.width = canvas.height = 0;
  return image;
}
