import { unzipSync } from "fflate";

const MAX_ENTRY = 120 * 1024 * 1024;

/**
 * The files of an Office or OpenDocument package that `wanted(name)` asks for. An entry that would
 * unpack to an unreasonable size is refused, so that a damaged or hostile file cannot fill memory.
 */
export function readPackage(bytes, wanted) {
  let files;
  try {
    files = unzipSync(bytes, { filter: (entry) => entry.originalSize <= MAX_ENTRY && wanted(entry.name) });
  } catch {
    throw new Error("This file is not a readable document.");
  }
  const decoder = new TextDecoder("utf-8");
  return {
    has: (name) => name in files,
    bytes: (name) => files[name],
    text: (name) => (files[name] ? decoder.decode(files[name]).replace(/^\uFEFF/, "") : null),
    names: () => Object.keys(files),
  };
}

/** `target` as a path inside the package, when it is written relative to the file `from`. */
export function resolvePath(from, target) {
  if (target.startsWith("/")) return target.slice(1);
  const parts = from.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "..") parts.pop();
    else if (part !== ".") parts.push(part);
  }
  return parts.join("/");
}

const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", bmp: "image/bmp", webp: "image/webp", tif: "image/tiff", tiff: "image/tiff", svg: "image/svg+xml", emf: "image/emf", wmf: "image/wmf" };
export const mimeOf = (name) => MIME[name.split(".").pop().toLowerCase()] ?? "application/octet-stream";
