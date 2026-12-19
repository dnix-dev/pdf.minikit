/** Measures the white border of a PDF page, so that image pages can copy it. */

// A nearly empty page must not squeeze the image into a sliver.
const MOST = 0.25;

/**
 * The border around whatever is not white in RGBA pixels, as [x, y] fractions of the
 * page per side. The smaller of two opposite sides is used for both, because a page
 * that ends halfway down does not have a half-page bottom margin.
 */
export function insetOf(data, width, height) {
  let left = width;
  let right = -1;
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (data[i] > 244 && data[i + 1] > 244 && data[i + 2] > 244) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return [0, 0];
  return [
    Math.min(MOST, left / width, (width - 1 - right) / width),
    Math.min(MOST, top / height, (height - 1 - bottom) / height),
  ];
}

const cache = new WeakMap();

export const marginKey = (page) => `${page.fileId}:${page.index}:${page.rotation}`;

async function measure(file, { index, rotation }) {
  const page = await file.rendered.getPage(index + 1);
  const turned = (page.rotate + rotation) % 360;
  const natural = page.getViewport({ scale: 1, rotation: turned });
  const viewport = page.getViewport({ scale: 300 / Math.max(natural.width, natural.height), rotation: turned });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, viewport }).promise;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const inset = insetOf(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return inset;
}

/** Each PDF page is only rendered once per rotation. */
export function pdfInset(file, page) {
  if (!cache.has(file.rendered)) cache.set(file.rendered, new Map());
  const known = cache.get(file.rendered);
  const key = marginKey(page);
  if (!known.has(key)) known.set(key, measure(file, page).catch(() => [0, 0]));
  return known.get(key);
}
