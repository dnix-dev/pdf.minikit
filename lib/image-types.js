/** Which images are accepted, and how the ones browsers cannot read are converted. */

const BROWSER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/bmp", "image/x-ms-bmp", "image/avif"];
const HEIC_TYPES = ["image/heic", "image/heif"];

// Some systems report no type for HEIC, so the extension is checked too.
export const isHeic = (file) => HEIC_TYPES.includes(file.type) || /\.(heic|heif)$/i.test(file.name);
export const isImage = (file) => BROWSER_TYPES.includes(file.type) || isHeic(file);

export const IMAGE_ACCEPT = [...BROWSER_TYPES, ...HEIC_TYPES, ".heic", ".heif"].join(",");
export const IMAGE_NAMES = "JPG, PNG, WebP, HEIC, GIF, BMP and AVIF";

/** A file the browser can draw. HEIC becomes a JPEG; anything else is returned unchanged. */
export async function readableImage(file) {
  if (!isHeic(file)) return file;
  // Loaded only when needed: the decoder is large.
  const { heicTo } = await import("heic-to/csp");
  const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: 0.95 });
  return new File([jpeg], file.name, { type: "image/jpeg" });
}
