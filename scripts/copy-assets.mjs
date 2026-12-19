// Copies the pdf.js and Tesseract.js runtime files into public/vendor so the
// app serves them itself and never calls a CDN.
import { cp, mkdir, readdir, rm } from "node:fs/promises";

const out = "public/vendor";
await rm(out, { recursive: true, force: true });
await mkdir(`${out}/pdfjs`, { recursive: true });
await mkdir(`${out}/tesseract/core`, { recursive: true });
await mkdir(`${out}/tesseract/lang`, { recursive: true });

const pdfjs = "node_modules/pdfjs-dist";
await cp(`${pdfjs}/legacy/build/pdf.worker.min.mjs`, `${out}/pdfjs/pdf.worker.min.mjs`);
for (const dir of ["cmaps", "standard_fonts", "wasm", "iccs"]) {
  await cp(`${pdfjs}/${dir}`, `${out}/pdfjs/${dir}`, { recursive: true });
}

await cp("node_modules/tesseract.js/dist/worker.min.js", `${out}/tesseract/worker.min.js`);
const core = "node_modules/tesseract.js-core";
for (const file of await readdir(core)) {
  // Only the LSTM builds are used, and the .wasm.js files contain the binary.
  if (/^tesseract-core.*lstm\.wasm\.js$/.test(file)) {
    await cp(`${core}/${file}`, `${out}/tesseract/core/${file}`);
  }
}
await cp(
  "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
  `${out}/tesseract/lang/eng.traineddata.gz`,
);
