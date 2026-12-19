import { vendorUrl } from "./assets";

let pdfjsPromise;

/** Loads pdf.js on first use; it only works in the browser. */
function getPdfjs() {
  pdfjsPromise ??= import("pdfjs-dist/legacy/build/pdf.mjs").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = vendorUrl("pdfjs/pdf.worker.min.mjs");
    return pdfjs;
  });
  return pdfjsPromise;
}

/** Opens a PDF for rendering. pdf.js takes over the buffer, so pass it a copy. */
export async function openForRender(bytes) {
  const pdfjs = await getPdfjs();
  return pdfjs.getDocument({
    data: bytes.slice(),
    cMapUrl: vendorUrl("pdfjs/cmaps/"),
    cMapPacked: true,
    standardFontDataUrl: vendorUrl("pdfjs/standard_fonts/"),
    wasmUrl: vendorUrl("pdfjs/wasm/"),
    iccUrl: vendorUrl("pdfjs/iccs/"),
  }).promise;
}
