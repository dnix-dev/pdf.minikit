import { PDFDocument } from "pdf-lib";
import { convertToPdf, DOC_ACCEPT, DOC_LABEL, DOC_NAMES, isDocument, legacyMessage } from "./convert/index";
import { IMAGE_ACCEPT, IMAGE_NAMES, isImage, readableImage } from "./image-types";
import { openForRender } from "./pdfjs";
import { newId } from "./ids.js";
import { readDetails } from "./metadata.js";

/** What the file pickers offer: PDFs, documents that are turned into PDFs, and images. */
export const FILE_ACCEPT = `application/pdf,${DOC_ACCEPT},${IMAGE_ACCEPT}`;
// One list for people to read, with a single "and" at the end.
export const FILE_NAMES = `PDF, ${DOC_NAMES.replace(" and ", ", ")}, ${IMAGE_NAMES}`;

export const PROTECTED_MESSAGE = "This PDF is protected. Remove the protection and add it again.";

/** An error whose message is safe to show to the user. */
export class RejectedFile extends Error {}

/**
 * Reads one file into memory and checks that it can be used later.
 * @param {File} file
 */
export async function loadFile(file) {
  const base = { id: newId(), name: file.name, size: file.size };

  if (isImage(file)) {
    let readable;
    try {
      readable = await readableImage(file);
      (await createImageBitmap(readable)).close();
    } catch {
      throw new RejectedFile("This image could not be read.");
    }
    // `original` is what the user picked, which is how a repeat is recognised.
    return { ...base, kind: "image", file: readable, original: file, pageCount: 1 };
  }

  const legacy = legacyMessage(file);
  if (legacy) throw new RejectedFile(legacy);

  // A document is turned into a PDF first, and from here on is treated as any PDF is.
  let converted = null;
  if (isDocument(file)) {
    try {
      converted = await convertToPdf(file);
    } catch (error) {
      throw new RejectedFile(`This ${DOC_LABEL(file)} file could not be converted. It may be damaged or protected.`);
    }
  } else if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new RejectedFile(`Only PDF, documents (${DOC_NAMES}) and images (${IMAGE_NAMES}) are supported.`);
  }

  const bytes = converted ? converted.bytes : new Uint8Array(await file.arrayBuffer());
  try {
    // pdf-lib builds the export, so it decides what is accepted. It throws on
    // any encrypted PDF, including ones that open without a password.
    const doc = await PDFDocument.load(bytes, { updateMetadata: false });
    const pageCount = doc.getPageCount();
    const rendered = await openForRender(bytes);
    // Each page's size as displayed, so that image pages can follow it.
    const sizes = doc.getPages().map((page) => {
      const { width, height } = page.getCropBox();
      return page.getRotation().angle % 180 === 0 ? [width, height] : [height, width];
    });
    // `original` is the document that was picked, which is how a repeat of it is recognised.
    return {
      ...base,
      kind: "pdf",
      bytes,
      rendered,
      pageCount,
      sizes,
      // A converted document only has its file name as a title, which is not a detail of its own.
      details: converted ? null : readDetails(doc),
      ...(converted ? { original: file, notes: converted.notes } : {}),
    };
  } catch (error) {
    // pdf-lib's error classes do not work with instanceof, so match the message.
    if (/is encrypted/i.test(error?.message) || error?.name === "PasswordException") {
      throw new RejectedFile(PROTECTED_MESSAGE);
    }
    throw new RejectedFile("This PDF could not be read. It may be damaged.");
  }
}
