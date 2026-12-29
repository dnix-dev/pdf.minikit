import { dngPreview } from "./dng.js";
import { svgToPng } from "./svg.js";

/** Which images are accepted, and how the ones browsers cannot read are converted. */

const BROWSER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/x-ms-bmp", "image/avif"];
const HEIC_TYPES = ["image/heic", "image/heif"];
const DNG_TYPES = ["image/x-adobe-dng", "image/dng"];
const SVG_TYPE = "image/svg+xml";

// Some systems report no type for HEIC or DNG, so the extension is checked too.
export const isHeic = (file) => HEIC_TYPES.includes(file.type) || /\.(heic|heif)$/i.test(file.name);
const isDng = (file) => DNG_TYPES.includes(file.type) || /\.dng$/i.test(file.name);
const isSvg = (file) => file.type === SVG_TYPE || /\.svg$/i.test(file.name);
export const isImage = (file) => BROWSER_TYPES.includes(file.type) || isHeic(file) || isDng(file) || isSvg(file);

export const IMAGE_ACCEPT = [...BROWSER_TYPES, ...HEIC_TYPES, ".heic", ".heif", ...DNG_TYPES, ".dng", SVG_TYPE, ".svg"].join(",");
export const IMAGE_NAMES = "JPG, PNG, WebP, SVG, HEIC, DNG, GIF, BMP and AVIF";

/** A file the browser can draw. HEIC and DNG become a JPEG and SVG a PNG; anything else is returned unchanged. */
export async function readableImage(file) {
  if (isDng(file)) {
    const preview = dngPreview(await file.arrayBuffer());
    if (!preview) throw new Error("This DNG has no JPEG preview.");
    return new File([preview], file.name, { type: "image/jpeg" });
  }
  if (isSvg(file)) return svgToPng(file);
  if (!isHeic(file)) return file;
  // Loaded only when needed: the decoder is large.
  const { heicTo } = await import("heic-to/csp");
  const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.95 });
  return new File([jpeg], file.name, { type: "image/jpeg" });
}
