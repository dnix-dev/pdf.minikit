// Runs after `next build`: writes out/sw.js with the list of files to cache.
import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const files = (await readdir("out", { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => path.relative("out", path.join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
  // The share-preview images are only fetched by other sites, never by the app itself.
  .filter((file) => file !== "sw.js" && !/(^|\/)(opengraph|twitter)-image\./.test(file))
  .sort();

async function version(list) {
  const hash = createHash("sha256");
  for (const file of list) hash.update(file).update(await readFile(`out/${file}`));
  return hash.digest("hex").slice(0, 12);
}

// OCR files are large and each device needs only one engine, so they are cached on use.
const ocr = files.filter((file) => file.startsWith("vendor/tesseract/"));
const shell = files.filter((file) => !ocr.includes(file));
// The app is the home page, which is exported as index.html.
const url = (file) => `${base}/${file === "index.html" ? "" : encodeURI(file)}`;

const template = await readFile("scripts/sw-template.js", "utf8");
await writeFile(
  "out/sw.js",
  [
    `const SHELL_CACHE = "shell-${await version(shell)}";`,
    `const OCR_CACHE = "ocr-${await version(ocr)}";`,
    `const HOME = "${base}/";`,
    `const SHELL = ${JSON.stringify(shell.map(url))};`,
    `const OCR_PREFIX = "${base}/vendor/tesseract/";`,
    template,
  ].join("\n"),
);
console.log(`sw.js: ${shell.length} files cached on first visit, ${ocr.length} on use`);
