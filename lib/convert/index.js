/**
 * Documents that are turned into a PDF when they are added, and then handled as any PDF is.
 * Each format has its own reader, loaded only when such a file is added. Everything happens in
 * the browser; no file is sent anywhere.
 */

const FORMATS = [
  { kind: "docx", label: "Word", extensions: ["docx", "docm", "dotx", "dotm"] },
  { kind: "odt", label: "OpenDocument text", extensions: ["odt", "ott"] },
  { kind: "ods", label: "OpenDocument spreadsheet", extensions: ["ods", "ots"] },
  { kind: "odp", label: "OpenDocument presentation", extensions: ["odp", "otp"] },
  { kind: "rtf", label: "RTF", extensions: ["rtf"] },
  { kind: "html", label: "web page", extensions: ["html", "htm", "xhtml"] },
  { kind: "md", label: "Markdown", extensions: ["md", "markdown"] },
  { kind: "txt", label: "text", extensions: ["txt", "text", "log"] },
  { kind: "csv", label: "CSV", extensions: ["csv", "tsv"] },
  { kind: "xlsx", label: "Excel", extensions: ["xlsx", "xlsm"] },
  { kind: "pptx", label: "PowerPoint", extensions: ["pptx", "pptm", "ppsx"] },
];

// Files that look like these cannot be read, and what to do instead.
const LEGACY = {
  doc: ["Word 97-2003", "a .docx file"],
  dot: ["Word 97-2003", "a .docx file"],
  xls: ["Excel 97-2003", "an .xlsx file"],
  ppt: ["PowerPoint 97-2003", "a .pptx file"],
  pps: ["PowerPoint 97-2003", "a .pptx file"],
  pages: ["Pages", "a .docx or PDF file"],
  numbers: ["Numbers", "an .xlsx or PDF file"],
  key: ["Keynote", "a .pptx or PDF file"],
  wps: ["WPS", "a .docx file"],
};

const extensionOf = (file) => /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase() ?? "";
const formatOf = (file) => FORMATS.find((format) => format.extensions.includes(extensionOf(file)));

export const isDocument = (file) => Boolean(formatOf(file));
/** A message when the file is a document that cannot be converted, otherwise null. */
export function legacyMessage(file) {
  const found = LEGACY[extensionOf(file)];
  return found ? `${found[0]} files cannot be converted. Save it as ${found[1]} and add it again.` : null;
}

export const DOC_ACCEPT = [...FORMATS.flatMap((format) => format.extensions.map((ext) => `.${ext}`)), ...Object.keys(LEGACY).map((ext) => `.${ext}`)].join(",");
export const DOC_NAMES = "DOCX, ODT, ODS, ODP, RTF, HTML, Markdown, TXT, CSV, XLSX and PPTX";
export const DOC_LABEL = (file) => formatOf(file)?.label ?? "document";

const baseName = (name) => name.replace(/\.[^.]+$/, "");

/**
 * Converts a document to PDF bytes.
 * @param {File} file
 * @returns {Promise<{ bytes: Uint8Array, notes: string[], pages: number }>}
 */
export async function convertToPdf(file) {
  const format = formatOf(file);
  const bytes = new Uint8Array(await file.arrayBuffer());
  // The old binary Office format, or a password-protected file, is not a zip at all.
  if (["docx", "odt", "ods", "odp", "xlsx", "pptx"].includes(format.kind) && !(bytes[0] === 0x50 && bytes[1] === 0x4b)) {
    throw new Error("This file is protected or in an older format.");
  }
  const title = baseName(file.name);
  const options = { title };
  let doc;
  switch (format.kind) {
    case "docx": doc = await (await import("./docx.js")).docxToDoc(bytes, options); break;
    case "odt": doc = await (await import("./odt.js")).odtToDoc(bytes, options); break;
    case "ods": doc = await (await import("./ods.js")).odsToDoc(bytes, options); break;
    case "odp": doc = await (await import("./odp.js")).odpToDoc(bytes, options); break;
    case "rtf": {
      const { decodeText } = await import("./text.js");
      doc = (await import("./rtf.js")).rtfToDoc(decodeText(bytes), options);
      break;
    }
    case "html": {
      const { decodeText } = await import("./text.js");
      doc = (await import("./html.js")).htmlToDoc(decodeText(bytes), options);
      break;
    }
    case "md": {
      const { decodeText } = await import("./text.js");
      doc = (await import("./markdown.js")).markdownToDoc(decodeText(bytes), options);
      break;
    }
    case "txt": {
      const text = await import("./text.js");
      doc = text.textToDoc(text.decodeText(bytes), options);
      break;
    }
    case "csv": {
      const text = await import("./text.js");
      doc = (await import("./sheet.js")).csvToDoc(text.decodeText(bytes), options);
      break;
    }
    case "xlsx": doc = await (await import("./xlsx.js")).xlsxToDoc(bytes, options); break;
    case "pptx": doc = await (await import("./pptx.js")).pptxToDoc(bytes, options); break;
  }
  if (doc.kind === "slides") return (await import("./slides.js")).renderSlides(doc);
  return (await import("./writer.js")).renderFlow(doc);
}
