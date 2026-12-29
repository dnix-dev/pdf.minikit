const stripExtension = (name) => name.replace(/\.(pdf|jpe?g|png|webp|svg|hei[cf]|gif|bmp|avif)$/i, "");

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

/** The snippets a file name can be composed from, and what each stands for. */
export const SNIPPETS = { "{name}": "File name", "{date}": "Date", "{time}": "Time", "{pages}": "Page count" };

/**
 * Puts real values in place of the snippets. `source` is the first file's name and
 * `pages` the number of pages. Anything else in braces is left as typed.
 */
export function fillName(template, { source, pages, date = new Date() }) {
  const two = (number) => String(number).padStart(2, "0");
  const values = {
    "{name}": stripExtension(source),
    "{date}": `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`,
    // A colon is not allowed in a file name.
    "{time}": `${two(date.getHours())}-${two(date.getMinutes())}`,
    "{pages}": String(pages),
  };
  return pdfName(template.replace(/\{[a-z]+\}/g, (snippet) => values[snippet] ?? snippet));
}

const KEY = "file-name";

/** The file name pattern kept in this browser from last time. Storage can be turned off. */
export function savedName() {
  try {
    return localStorage.getItem(KEY) ?? "merged";
  } catch {
    return "merged";
  }
}

/** Keeps the pattern for next time; an empty one goes back to the default. */
export function saveName(name) {
  try {
    if (name.trim()) localStorage.setItem(KEY, name);
    else localStorage.removeItem(KEY);
  } catch {
    // The name then only lasts until the page is closed.
  }
}
