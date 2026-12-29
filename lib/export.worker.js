// Assembles the output PDFs off the main thread.
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";
import { zipSync } from "fflate";
import { layoutFor, sheetFor } from "./layout";
import { applyDetails } from "./metadata";
import { groupPages } from "./pages";
import { hasPageText, imageMark, pageText, placeOnPage } from "./page-text";
import { resizePage } from "./resize";
import { drawnFlip, tiltFit } from "./picture-edit";
import { picturePlacement, stampPlacement } from "./stamp-pdf";

/** Adds a page of one or more images with their invisible text. Rotation is already applied. */
async function addImagePage(output, group, sources, options, stamped) {
  const layout = layoutFor(group[0], options);
  const parts = [];
  for (const entry of group) {
    const { fileId, like, place } = entry;
    const source = sources.get(fileId);
    parts.push({
      source,
      entry,
      sheet: sheetFor(source.width, source.height, true, layout, like, place),
    });
  }
  const page = output.addPage(parts[0].sheet.page);

  // Images added on the pictures sit on the page, in its thousandths: those marked behind
  // go under every picture, the rest above.
  const { width, height } = page.getSize();
  const added = group.flatMap((entry) => entry.stamps ?? []);
  const drawStamps = async (list) => {
    for (const stamp of list) {
      let image = stamped.get(stamp.id);
      if (!image) stamped.set(stamp.id, (image = await embed(output, sources.get(stamp.id))));
      page.drawImage(image, picturePlacement(stamp, { x: 0, y: 0, width, height }));
    }
  };
  await drawStamps(added.filter((stamp) => stamp.behind));

  for (const { source, sheet, entry } of parts) {
    const image =
      source.type === "image/png"
        ? await output.embedPng(source.bytes)
        : await output.embedJpg(source.bytes);
    // Its own flip and tilt, about the middle of its box. The bytes are already turned by the page's rotation.
    const { box } = sheet;
    const [fx, fy] = drawnFlip(entry);
    const fit = tiltFit(box.width, box.height, entry.tilt);
    const where = entry.tilt || fx < 0 || fy < 0
      ? stampPlacement({ cx: box.x + box.width / 2, cy: box.y + box.height / 2, width: box.width * fit, height: box.height * fit, turn: (360 - (entry.tilt ?? 0)) % 360, flipX: fx < 0, flipY: fy < 0 })
      : box;
    page.drawImage(image, where);

    const text = (await PDFDocument.load(source.text)).getPage(0);
    // An image with no readable text has nothing to overlay, and mirrored words cannot be searched.
    if (text.node.Contents() && fx > 0 && fy > 0) page.drawPage(await output.embedPage(text), where);
  }

  await drawStamps(added.filter((stamp) => !stamp.behind));
}

/** Page numbers and the watermark, over everything else on each page, the way up the page is seen. */
async function addPageText(output, settings) {
  const pages = output.getPages();
  const fonts = new Map();
  const font = async (bold) => {
    if (!fonts.has(bold)) fonts.set(bold, await output.embedFont(bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica));
    return fonts.get(bold);
  };
  const [regular, heavy] = [await font(false), await font(true)];
  const widthOf = (text, bold) => (bold ? heavy : regular).widthOfTextAtSize(text, 1);

  // Embedded once, however many pages carry it.
  const picture = settings.image && (await embed(output, settings.image));

  for (const [i, page] of pages.entries()) {
    const crop = page.getCropBox();
    const rotation = page.getRotation().angle;
    const seen = rotation % 180 ? { width: crop.height, height: crop.width } : crop;
    const mark = picture && imageMark(seen, settings);
    if (mark) {
      // Its bottom left corner is where a line of text as wide as it, along its foot, would start.
      const foot = { x: mark.x + mark.width / 2, y: mark.y + mark.height, angle: 0 };
      const { x, y, angle } = placeOnPage(foot, mark.width, crop, rotation);
      page.drawImage(picture, { x, y, width: mark.width, height: mark.height, rotate: degrees(angle), opacity: mark.opacity });
    }
    for (const item of pageText(seen, { number: i + 1, total: pages.length }, settings, widthOf)) {
      const { x, y, angle } = placeOnPage(item, widthOf(item.text, item.bold) * item.size, crop, rotation);
      page.drawText(item.text, {
        x, y, size: item.size, font: item.bold ? heavy : regular, rotate: degrees(angle),
        color: rgb(item.gray, item.gray, item.gray), opacity: item.opacity,
      });
    }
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
  for (const group of groupPages(pages)) {
    if (copies[position]) {
      output.addPage(copies[position]);
      // Drawn before resizing, so added images are scaled along with the page.
      const copy = copies[position];
      const stamps = group[0].stamps ?? [];
      const draw = async (list) => {
        for (const stamp of list) {
          let image = images.get(stamp.id);
          if (!image) images.set(stamp.id, (image = await embed(output, sources.get(stamp.id))));
          copy.drawImage(image, stampPlacement(stamp));
        }
      };
      // Images marked behind go under the page's own content, which is then on top of them.
      const behind = stamps.filter((stamp) => stamp.behind);
      if (behind.length > 0) {
        copy.node.normalize();
        // A stream of its own, so that it can be moved to the front of the page's contents.
        copy.getContentStream(false);
        await draw(behind);
        const contents = copy.node.Contents();
        contents.insert(0, contents.get(contents.size() - 1));
        contents.remove(contents.size() - 1);
        // What is drawn next goes in a stream after the page's content.
        copy.getContentStream(false);
      }
      await draw(stamps.filter((stamp) => !stamp.behind));
      resizePage(output, copies[position], { ...options, turn: group[0].orientation });
    } else await addImagePage(output, group, sources, options, images);
    position += group.length;
  }
  const { pageText: written } = options;
  if (written && hasPageText(written)) await addPageText(output, written);
  applyDetails(output, options.details);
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
