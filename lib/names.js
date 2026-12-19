const stripExtension = (name) => name.replace(/\.(pdf|jpe?g|png|webp)$/i, "");

/** Makes a safe .pdf file name from what the user typed. */
export function pdfName(text, fallback = "merged") {
  const cleaned = stripExtension(text.replace(/[\\/:*?"<>|]+/g, "-").trim());
  return `${cleaned || fallback}.pdf`;
}

/** Split files are named after their source when all pages share one. */
export function splitBaseName(pages, files, exportName) {
  const ids = new Set(pages.map((page) => page.fileId));
  if (ids.size === 1) return stripExtension(files.find((file) => ids.has(file.id)).name);
  return stripExtension(pdfName(exportName));
}
