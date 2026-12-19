import { PDFDocument } from "pdf-lib";
import { openForRender } from "./pdfjs";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export const PROTECTED_MESSAGE = "This PDF is protected. Remove the protection and add it again.";

/** An error whose message is safe to show to the user. */
export class RejectedFile extends Error {}

/**
 * Reads one file into memory and checks that it can be used later.
 * @param {File} file
 */
export async function loadFile(file) {
  const base = { id: crypto.randomUUID(), name: file.name, size: file.size };

  if (IMAGE_TYPES.includes(file.type)) {
    try {
      (await createImageBitmap(file)).close();
    } catch {
      throw new RejectedFile("This image could not be read.");
    }
    return { ...base, kind: "image", file, pageCount: 1 };
  }

  if (file.type !== "application/pdf" && !/\.pdf$/i.test(file.name)) {
    throw new RejectedFile("Only PDF, JPG, PNG and WebP files are supported.");
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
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
    return { ...base, kind: "pdf", bytes, rendered, pageCount, sizes };
  } catch (error) {
    // pdf-lib's error classes do not work with instanceof, so match the message.
    if (/is encrypted/i.test(error?.message) || error?.name === "PasswordException") {
      throw new RejectedFile(PROTECTED_MESSAGE);
    }
    throw new RejectedFile("This PDF could not be read. It may be damaged.");
  }
}
