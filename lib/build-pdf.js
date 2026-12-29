import { encodeImage } from "./image";
import { createOcr } from "./ocr";
import { encodeStamp } from "./stamps";

// OCR is slow, so an image is only read again if it has been rotated.
const textCache = new WeakMap();

/** Gathers what the worker needs: PDF bytes, and for images a picture plus its text. */
async function collectSources(outputs, files, options, onProgress) {
  const rotations = new Map(
    outputs.flatMap((output) => output.pages.map((page) => [page.fileId, page.rotation])),
  );
  const used = files.filter((file) => rotations.has(file.id));
  const sources = new Map();
  const images = used.filter((file) => file.kind === "image");

  for (const file of used) {
    if (file.kind === "pdf") sources.set(file.id, file.bytes);
  }

  for (const stamp of outputs.flatMap((output) => output.pages.flatMap((page) => page.stamps ?? []))) {
    if (!sources.has(stamp.id)) sources.set(stamp.id, await encodeStamp(stamp.file));
  }

  let ocr;
  try {
    for (const [i, { id, name, file }] of images.entries()) {
      const rotation = rotations.get(id);
      if (!textCache.has(file)) textCache.set(file, new Map());
      let text = textCache.get(file).get(rotation);
      if (!text) {
        onProgress(`Reading text in image ${i + 1} of ${images.length}: ${name}`);
        ocr ??= await createOcr();
        text = await ocr.recognize(file, rotation);
        textCache.get(file).set(rotation, text);
      }
      sources.set(id, { ...(await encodeImage(file, rotation, options.quality)), text });
    }
  } finally {
    await ocr?.close();
  }
  return sources;
}

/**
 * @param {{name: string, pages: object[]}[]} outputs one entry per file to create
 * @returns {Promise<{name: string, bytes: Uint8Array}>} a PDF, or a ZIP if there are several
 */
export async function buildFiles(outputs, files, options, onProgress) {
  const sources = await collectSources(outputs, files, options, onProgress);
  // The watermark image goes over as the bytes that will be embedded, its size in pixels with it.
  const { image } = options.pageText ?? {};
  if (image) {
    const encoded = { ...(await encodeStamp(image.file)), width: image.width, height: image.height };
    options = { ...options, pageText: { ...options.pageText, image: encoded } };
  }
  const worker = new Worker(new URL("./export.worker.js", import.meta.url), { type: "module" });
  try {
    return await new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => {
        if (data.progress) onProgress(data.progress);
        else if (data.error) reject(new Error(data.error));
        else resolve(data.result);
      };
      worker.onerror = (event) => reject(new Error(event.message || "The export worker failed."));
      worker.postMessage({ sources, outputs, options });
    });
  } finally {
    worker.terminate();
  }
}
