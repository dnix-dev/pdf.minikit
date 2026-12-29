/**
 * SVG images. An SVG has no pixels of its own, so it is drawn once, large enough to stay sharp on a printed page, and
 * from then on is treated as any picture is. It is drawn as an image, so its scripts do not run and it loads nothing.
 */

// About 200 pixels to the inch across the long side of A4.
const LONGEST = 2400;

const UNITS = { "": 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4 };

const length = (value) => {
  const [, number, unit] = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z]*)\s*$/i.exec(value ?? "") ?? [];
  return Number(number) * UNITS[unit?.toLowerCase()] || 0;
};

/**
 * The size to draw an SVG at, and the view box to draw, from its root's `width`, `height` and `viewBox`. A missing side
 * follows the view box, and one with no size at all is 300 by 150, as in a web page.
 */
export function svgSize(width, height, viewBox) {
  const box = (viewBox ?? "").trim().split(/[\s,]+/).map(Number);
  const boxed = box.length === 4 && box[2] > 0 && box[3] > 0;
  let [across, down] = [length(width), length(height)];
  if (boxed) {
    if (!across && !down) [across, down] = [box[2], box[3]];
    else if (!across) across = (down * box[2]) / box[3];
    else if (!down) down = (across * box[3]) / box[2];
  }
  [across, down] = [across || 300, down || 150];
  const scale = LONGEST / Math.max(across, down);
  return {
    width: Math.max(1, Math.round(across * scale)),
    height: Math.max(1, Math.round(down * scale)),
    viewBox: boxed ? viewBox : `0 0 ${across} ${down}`,
  };
}

/** The SVG as a PNG, keeping what is see-through. */
export async function svgToPng(file) {
  const parsed = new DOMParser().parseFromString(await file.text(), "image/svg+xml");
  const root = parsed.documentElement;
  if (root.localName !== "svg" || parsed.querySelector("parsererror")) throw new Error("This SVG could not be read.");
  const size = svgSize(root.getAttribute("width"), root.getAttribute("height"), root.getAttribute("viewBox"));
  for (const [name, value] of Object.entries(size)) root.setAttribute(name, value);

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(root)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d").drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    canvas.width = canvas.height = 0;
    if (!blob) throw new Error("The image is too large to process.");
    return new File([blob], file.name, { type: "image/png" });
  } finally {
    URL.revokeObjectURL(url);
  }
}
