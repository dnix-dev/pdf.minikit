// Assembles the output PDFs off the main thread.
import { degrees, PDFDocument } from "pdf-lib";
import { zipSync } from "fflate";
import { layoutImage, sheetFor } from "./layout";
import { resizePage } from "./resize";

/** Adds an image page with its invisible text on top. Rotation is already applied. */
async function addImagePage(output, source, options, like) {
  const image =
    source.type === "image/png"
      ? await output.embedPng(source.bytes)
      : await output.embedJpg(source.bytes);
  const { page: size, box } =
    sheetFor(source.width, source.height, true, options, like) ??
    layoutImage(source.width, source.height, options);
  const page = output.addPage(size);
  page.drawImage(image, box);

  const text = (await PDFDocument.load(source.text)).getPage(0);
  // An image with no readable text has nothing to overlay.
  if (text.node.Contents()) page.drawPage(await output.embedPage(text), box);
}

async function assemble(pages, sources, load, options) {
  const output = await PDFDocument.create();

  // Copy each PDF's pages in one call so shared fonts and images are stored once.
  const bySource = new Map();
  pages.forEach((page, position) => {
    if (sources.get(page.fileId).text) return;
    if (!bySource.has(page.fileId)) bySource.set(page.fileId, []);
    bySource.get(page.fileId).push({ ...page, position });
  });

  const copies = new Array(pages.length);
  for (const [fileId, wanted] of bySource) {
    const copied = await output.copyPages(await load(fileId), wanted.map((page) => page.index));
    wanted.forEach((page, i) => {
      const copy = copied[i];
      if (page.rotation) copy.setRotation(degrees((copy.getRotation().angle + page.rotation) % 360));
      copies[page.position] = copy;
    });
  }

  for (const [position, page] of pages.entries()) {
    if (copies[position]) {
      output.addPage(copies[position]);
      resizePage(output, copies[position], options);
    } else await addImagePage(output, sources.get(page.fileId), options, page.like);
  }
  return output.save();
}

self.onmessage = async ({ data: { sources, outputs, options } }) => {
  try {
    const loaded = new Map();
    const load = (id) => {
      if (!loaded.has(id)) loaded.set(id, PDFDocument.load(sources.get(id), { updateMetadata: false }));
      return loaded.get(id);
    };

    const results = [];
    for (const [i, { name, pages }] of outputs.entries()) {
      self.postMessage({ progress: `Building file ${i + 1} of ${outputs.length}` });
      results.push({ name, bytes: await assemble(pages, sources, load, options) });
    }

    let result = results[0];
    if (results.length > 1) {
      // PDFs are already compressed, so the ZIP only stores them.
      const entries = Object.fromEntries(results.map((file) => [file.name, file.bytes]));
      result = { name: "split.zip", bytes: zipSync(entries, { level: 0 }) };
    }
    self.postMessage({ result }, [result.bytes.buffer]);
  } catch (error) {
    self.postMessage({ error: String(error?.message ?? error) });
  }
};
