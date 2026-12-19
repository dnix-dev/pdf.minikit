import { vendorUrl } from "./assets";
import { drawImage, MAX_SIDE, toBlob } from "./image";

export const OCR_UNAVAILABLE =
  "Text reading could not start. If you are offline, connect once and try again.";

export class OcrUnavailable extends Error {}

/**
 * Starts one OCR worker. Call recognize() per image, then close().
 * Tesseract.js runs in its own Web Worker.
 */
export async function createOcr() {
  const { createWorker, OEM } = await import("tesseract.js");
  // If the language data fails to load, createWorker() never settles, so also
  // listen to the error handler.
  let fail;
  const failed = new Promise((_, reject) => {
    fail = () => reject(new OcrUnavailable(OCR_UNAVAILABLE));
  });
  const starting = createWorker("eng", OEM.LSTM_ONLY, {
    errorHandler: (error) => {
      console.error(error);
      fail();
    },
    workerPath: vendorUrl("tesseract/worker.min.js"),
    corePath: vendorUrl("tesseract/core"),
    langPath: vendorUrl("tesseract/lang"),
    workerBlobURL: false,
  });
  starting.catch(fail);
  const worker = await Promise.race([starting, failed]);

  return {
    /** @returns {Promise<Uint8Array>} a one-page PDF holding only invisible text */
    async recognize(file, rotation) {
      const canvas = await drawImage(file, rotation, MAX_SIDE);
      const image = await toBlob(canvas, "image/png");
      canvas.width = canvas.height = 0;
      const { data } = await worker.recognize(
        image,
        { pdfTitle: "", pdfTextOnly: true },
        { pdf: true },
      );
      return new Uint8Array(data.pdf);
    },
    close: () => worker.terminate(),
  };
}
