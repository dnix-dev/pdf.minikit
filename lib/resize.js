import { clip, endPath, popGraphicsState, pushGraphicsState, rectangle } from "pdf-lib";
import { sheetFor } from "./layout.js";

/** Puts a copied PDF page, scaled to fit, in the middle of a blank page of the shared size. */
export function resizePage(output, page, options) {
  const crop = page.getCropBox();
  const sideways = page.getRotation().angle % 180 !== 0;
  const shown = sideways ? [crop.height, crop.width] : [crop.width, crop.height];
  const sheet = sheetFor(...shown, false, options);
  if (!sheet) return;
  const scale = sheet.box.width / shown[0];
  const [width, height] = sideways ? [sheet.page[1], sheet.page[0]] : sheet.page;

  // Content that was cropped away must not reappear in the blank space.
  page.node.normalize();
  const operators = [pushGraphicsState(), rectangle(crop.x, crop.y, crop.width, crop.height), clip(), endPath()];
  page.node.wrapContentStreams(
    output.context.register(output.context.contentStream(operators)),
    output.context.register(output.context.contentStream([popGraphicsState()])),
  );

  // Scaling in place keeps links and form fields attached to the page.
  page.scaleContent(scale, scale);
  page.scaleAnnotations(scale, scale);
  const x = (crop.x + crop.width / 2) * scale - width / 2;
  const y = (crop.y + crop.height / 2) * scale - height / 2;
  for (const set of ["setMediaBox", "setCropBox", "setBleedBox", "setTrimBox", "setArtBox"]) {
    page[set](x, y, width, height);
  }
}
