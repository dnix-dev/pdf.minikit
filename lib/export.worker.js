// Assembles the output PDFs off the main thread.
import { degrees, PDFDocument } from "pdf-lib";
import { zipSync } from "fflate";
import { layoutFor, sheetFor } from "./layout";
import { groupPages } from "./pages";
import { resizePage } from "./resize";
import { stampPlacement } from "./stamp-pdf";

/** Adds a page of one or more images with their invisible text. Rotation is already applied. */
async function addImagePage(output, group, sources, options) {
  let page;
  // A shared page takes the shape chosen for its first image.
  const layout = layoutFor(group[0], options);
  for (const [slot, { fileId, like, place }] of group.entries()) {
    const source = sources.get(fileId);
    const image =
      source.type === "image/png"
        ? await output.embedPng(source.bytes)
        : await output.embedJpg(source.bytes);
    const sheet = sheetFor(source.width, source.height, true, layout, like, place, slot);
    page ??= output.addPage(sheet.page);
    page.drawImage(image, sheet.box);

    const text = (await PDFDocument.load(source.text)).getPage(0);
    // An image with no readable text has nothing to overlay.
    if (text.node.Contents()) page.drawPage(await output.embedPage(text), sheet.box);
  }
}

const embed = (output, source) =>
  source.type === "image/png" ? output.embedPng(source.bytes) : output.embedJpg(source.bytes);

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

  const isImage = (page) => Boolean(sources.get(page.fileId).text);
  let position = 0;
  const images = new Map();
  for (const group of groupPages(pages, isImage, options.perPage)) {
    if (copies[position]) {
      output.addPage(copies[position]);
      // Drawn before resizing, so added images are scaled along with the page.
      for (const stamp of group[0].stamps ?? []) {
        let image = images.get(stamp.id);
        if (!image) images.set(stamp.id, (image = await embed(output, sources.get(stamp.id))));
        copies[position].drawImage(image, stampPlacement(stamp));
      }
      resizePage(output, copies[position], { ...options, turn: group[0].orientation });
    } else await addImagePage(output, group, sources, options);
    position += group.length;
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
