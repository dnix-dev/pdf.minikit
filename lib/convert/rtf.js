import { mergeRuns } from "./docx.js";

/** Rich Text Format: the text with its bold, italic, sizes, colours, lists of tabs and tables. */

const SKIP = new Set(["stylesheet", "info", "header", "headerl", "headerr", "headerf", "footer", "footerl", "footerr", "footerf", "fldinst", "private", "colortbl", "fonttbl", "listtable", "listoverridetable", "rsidtbl", "generator", "themedata", "colorschememapping", "datastore", "latentstyles", "pgptbl", "revtbl", "mmathPr", "xmlnstbl", "bkmkstart", "bkmkend", "object", "shpinst", "nonshppict"]);
const STYLE_WORDS = new Set(["b", "i", "ul", "uld", "uldb", "ulw", "ulnone", "strike", "super", "sub", "nosupersub", "caps", "scaps", "fs", "cf", "cb", "highlight", "plain", "f"]);
const SPECIAL = { emdash: "\u2014", endash: "\u2013", bullet: "\u2022", lquote: "\u2018", rquote: "\u2019", ldblquote: "\u201c", rdblquote: "\u201d", emspace: " ", enspace: " ", qmspace: " ", tab: "\t" };

const cp1252 = new TextDecoder("windows-1252");

export function rtfToDoc(source, { title } = {}) {
  const fonts = new Map();
  // Entry 0 is the automatic colour, which is how the text already looks.
  const colours = [];
  const blocks = [];
  const notes = [];
  let page = {};
  let skippedPictures = 0;

  let state = { bold: false, italic: false, underline: false, strike: false, size: 12, colour: 0, font: 0, bg: 0, sup: false, sub: false, caps: false, align: "left", left: 0, first: 0, before: 0, after: 0 };
  const stack = [];
  let skipDepth = 0;
  let ignorable = false;
  let dest = null; // fonttbl / colortbl / pict collect something other than text
  let destDepth = 0;
  let runs = [];
  let text = "";
  let uc = 1;
  let skipChars = 0;
  let inTable = false;
  let cell = null;
  let row = null;
  let tableRows = [];
  let picture = null;
  let fontEntry = null;
  let colourAcc = [null, null, null];

  const family = (id) => fonts.get(id) ?? undefined;
  const style = () => ({
    ...(state.bold ? { bold: true } : {}),
    ...(state.italic ? { italic: true } : {}),
    ...(state.underline ? { underline: true } : {}),
    ...(state.strike ? { strike: true } : {}),
    size: state.size,
    ...(state.colour && colours[state.colour] ? { color: colours[state.colour] } : {}),
    ...(state.bg && colours[state.bg] ? { bg: colours[state.bg] } : {}),
    ...(family(state.font) && family(state.font) !== "sans" ? { family: family(state.font) } : {}),
    ...(state.sup ? { sup: true } : {}),
    ...(state.sub ? { sub: true } : {}),
    ...(state.caps ? { caps: true } : {}),
  });
  const flushText = () => {
    if (text) runs.push({ text, ...style() });
    text = "";
  };
  const emit = (target) => {
    flushText();
    const out = target ?? blocks;
    out.push({
      type: "p",
      runs: mergeRuns(runs),
      size: state.size,
      align: state.align,
      indentLeft: Math.max(state.left, 0),
      indentFirst: state.first,
      before: state.before,
      after: state.after,
    });
    runs = [];
  };
  const closeTable = () => {
    if (tableRows.length) blocks.push({ type: "table", rows: tableRows, borders: true, headerRows: 0 });
    tableRows = [];
    inTable = false;
  };

  const tokens = source.matchAll(/\\([a-zA-Z]+)(-?\d+)? ?|\\'([0-9a-fA-F]{2})|\\([^a-zA-Z])|([{}])|([^\\{}]+)/g);
  for (const token of tokens) {
    const [, word, param, hex, symbol, brace, plain] = token;
    if (brace === "{") {
      stack.push({ state: { ...state }, uc, skipDepth });
      if (skipDepth) skipDepth++;
      continue;
    }
    if (brace === "}") {
      if (dest && stack.length === destDepth) {
        if (dest === "pict" && picture) {
          const data = picture.hex.length >= 8 ? Uint8Array.from(picture.hex.match(/../g).map((h) => parseInt(h, 16))) : null;
          if (data && picture.mime) {
            flushText();
            if (runs.length) emit();
            blocks.push({ type: "image", data, mime: picture.mime, ...(picture.width ? { width: picture.width, height: picture.height } : {}) });
          } else skippedPictures++;
          picture = null;
        }
        dest = null;
      }
      const top = stack.pop();
      if (top) {
        flushText();
        state = top.state;
        uc = top.uc;
        skipDepth = top.skipDepth;
      }
      continue;
    }
    if (skipChars > 0 && (plain || hex)) {
      // The characters after \uN stand in for it in readers that cannot show it.
      if (plain) {
        const take = Math.min(skipChars, plain.length);
        skipChars -= take;
        if (plain.length > take) text += plain.slice(take);
        continue;
      }
      skipChars--;
      continue;
    }
    if (skipDepth) continue;
    if (ignorable) {
      // `{\*\word ...}` is skipped, except for the picture wrapper that holds the real picture.
      ignorable = false;
      if (word !== "shppict") {
        skipDepth = 1;
        continue;
      }
    }

    if (hex !== undefined) {
      const char = cp1252.decode(Uint8Array.of(parseInt(hex, 16)));
      if (dest === "fonttbl") continue;
      text += char;
      continue;
    }
    if (symbol !== undefined) {
      if (symbol === "*") {
        ignorable = true;
        continue;
      }
      if (symbol === "~") text += "\u00a0";
      else if (symbol === "_") text += "-";
      else if (symbol === "-") text += "";
      else if (symbol === "\n" || symbol === "\r") {
        if (!dest) {
          flushText();
          emit();
        }
      } else if ("\\{}".includes(symbol)) text += symbol;
      continue;
    }
    if (plain !== undefined) {
      const clean = plain.replace(/[\r\n]+/g, "");
      if (dest === "fonttbl") {
        if (fontEntry !== null && /;/.test(clean)) {
          const name = clean.replace(/;.*/, "");
          if (/courier|mono|menlo|monaco|consolas/i.test(name)) fonts.set(fontEntry, "mono");
          else if (/times|georgia|garamond|palatino|serif(?!.*sans)/i.test(name)) fonts.set(fontEntry, "serif");
          fontEntry = null;
        }
        continue;
      }
      if (dest === "colortbl") {
        if (clean.includes(";")) {
          for (let i = 0; i < clean.split(";").length - 1; i++) {
            colours.push(colourAcc[0] === null ? null : colourAcc.map((n) => (n ?? 0).toString(16).padStart(2, "0")).join("").toUpperCase());
            colourAcc = [null, null, null];
          }
        }
        continue;
      }
      if (dest === "pict") {
        picture.hex += clean.replace(/[^0-9a-fA-F]/g, "");
        continue;
      }
      text += clean;
      continue;
    }

    const n = param === undefined ? undefined : Number(param);
    // Text written so far keeps the look it was written with.
    if (STYLE_WORDS.has(word)) flushText();
    if (SKIP.has(word) && word !== "fonttbl" && word !== "colortbl") {
      skipDepth = 1;
      continue;
    }
    switch (word) {
      case "fonttbl": dest = "fonttbl"; destDepth = stack.length; break;
      case "colortbl": dest = "colortbl"; destDepth = stack.length; colourAcc = [null, null, null]; break;
      case "pict": dest = "pict"; destDepth = stack.length; picture = { hex: "", mime: null, width: 0, height: 0 }; break;
      case "pngblip": if (picture) picture.mime = "image/png"; break;
      case "jpegblip": if (picture) picture.mime = "image/jpeg"; break;
      case "picwgoal": if (picture) picture.width = n / 20; break;
      case "pichgoal": if (picture) picture.height = n / 20; break;
      case "red": colourAcc[0] = n; break;
      case "green": colourAcc[1] = n; break;
      case "blue": colourAcc[2] = n; break;
      case "f":
        if (dest === "fonttbl") fontEntry = n;
        else state.font = n;
        break;
      case "fmodern": if (dest === "fonttbl") fonts.set(fontEntry, "mono"); break;
      case "froman": if (dest === "fonttbl") fonts.set(fontEntry, "serif"); break;
      case "fswiss": case "fnil": if (dest === "fonttbl" && !fonts.has(fontEntry)) fonts.set(fontEntry, "sans"); break;
      case "uc": uc = n ?? 1; break;
      case "u": {
        if (dest) break;
        text += String.fromCodePoint(n < 0 ? n + 65536 : n);
        skipChars = uc;
        break;
      }
      case "par": case "sect":
        if (inTable && cell) {
          emit(cell.blocks);
        } else {
          if (tableRows.length) closeTable();
          emit();
        }
        break;
      case "line": flushText(); runs.push({ br: true }); break;
      case "page": flushText(); if (runs.length) emit(); blocks.push({ type: "pagebreak" }); break;
      case "pard":
        Object.assign(state, { align: "left", left: 0, first: 0, before: 0, after: 0 });
        if (inTable && !cell) inTable = false;
        break;
      case "plain": Object.assign(state, { bold: false, italic: false, underline: false, strike: false, size: 12, colour: 0, bg: 0, sup: false, sub: false, caps: false }); break;
      case "b": state.bold = n !== 0; break;
      case "i": state.italic = n !== 0; break;
      case "ul": case "uld": case "uldb": case "ulw": state.underline = n !== 0; break;
      case "ulnone": state.underline = false; break;
      case "strike": state.strike = n !== 0; break;
      case "super": state.sup = true; state.sub = false; break;
      case "sub": state.sub = true; state.sup = false; break;
      case "nosupersub": state.sup = false; state.sub = false; break;
      case "caps": case "scaps": state.caps = n !== 0; break;
      case "fs": if (n) state.size = n / 2; break;
      case "cf": state.colour = n; break;
      case "cb": case "highlight": state.bg = n; break;
      case "ql": state.align = "left"; break;
      case "qc": state.align = "center"; break;
      case "qr": state.align = "right"; break;
      case "qj": state.align = "justify"; break;
      case "li": case "lin": state.left = n / 20; break;
      case "fi": state.first = n / 20; break;
      case "sb": state.before = n / 20; break;
      case "sa": state.after = n / 20; break;
      case "tab": text += "\t"; break;
      case "paperw": page.width = n / 20; break;
      case "paperh": page.height = n / 20; break;
      case "margl": page.left = n / 20; break;
      case "margr": page.right = n / 20; break;
      case "margt": page.top = n / 20; break;
      case "margb": page.bottom = n / 20; break;
      case "trowd": row = { cells: [] }; inTable = true; cell = { blocks: [], span: 1 }; break;
      case "intbl": inTable = true; if (!cell) cell = { blocks: [], span: 1 }; break;
      case "cell":
        if (inTable) {
          flushText();
          if (runs.length) emit(cell.blocks);
          row ??= { cells: [] };
          row.cells.push(cell);
          cell = { blocks: [], span: 1 };
        }
        break;
      case "row":
        if (row) {
          tableRows.push(row);
          row = null;
        }
        cell = null;
        break;
      default:
        if (word in SPECIAL) text += SPECIAL[word];
    }
  }
  flushText();
  if (tableRows.length) closeTable();
  if (runs.length) emit();
  if (skippedPictures) notes.push(`${skippedPictures} picture${skippedPictures === 1 ? "" : "s"} in this file could not be shown.`);

  const cleanPage = {};
  for (const key of ["width", "height", "left", "right", "top", "bottom"]) if (page[key] > 0) cleanPage[key] = page[key];
  return {
    blocks,
    page: cleanPage.width > 100 && cleanPage.height > 100 ? cleanPage : undefined,
    title,
    notes,
    defaultSize: 12,
  };
}
