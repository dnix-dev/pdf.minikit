import { element, elements, parseXml } from "./xml.js";
import { HEADING_SIZES } from "./writer.js";
import { mimeOf, readPackage, resolvePath } from "./zip.js";

const HIGHLIGHT = {
  yellow: "FFFF00", green: "00FF00", cyan: "00FFFF", magenta: "FF00FF", blue: "0000FF", red: "FF0000", darkBlue: "000080",
  darkCyan: "008080", darkGreen: "008000", darkMagenta: "800080", darkRed: "800000", darkYellow: "808000",
  darkGray: "A9A9A9", lightGray: "D3D3D3", black: "000000", white: "FFFFFF",
};
const SERIF = /times|georgia|garamond|cambria|palatino|book antiqua|century|baskerville|constantia|minion|serif(?!.*sans)/i;
const MONO = /courier|consolas|mono|lucida console|menlo|monaco|code/i;

const family = (name) => (!name ? undefined : MONO.test(name) ? "mono" : SERIF.test(name) && !/sans/i.test(name) ? "serif" : "sans");
const on = (node) => node && !["0", "false", "off", "none"].includes(node.attrs["w:val"] ?? "true");
const twips = (value) => (value === undefined ? undefined : Number(value) / 20);
const num = (value) => (value === undefined || value === "" ? undefined : Number(value));

function roman(n, upper) {
  const table = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [value, text] of table) while (n >= value) { out += text; n -= value; }
  return upper ? out.toUpperCase() : out;
}
function letters(n, upper) {
  let out = "";
  for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(97 + ((k - 1) % 26)) + out;
  return upper ? out.toUpperCase() : out;
}
const formatNumber = (n, format) => {
  switch (format) {
    case "lowerLetter": return letters(n, false);
    case "upperLetter": return letters(n, true);
    case "lowerRoman": return roman(n, false);
    case "upperRoman": return roman(n, true);
    case "decimalZero": return String(n).padStart(2, "0");
    default: return String(n);
  }
};

/** The character properties a `w:rPr` sets, leaving out what it does not mention. */
function runProps(rPr) {
  const out = {};
  if (!rPr) return out;
  for (const node of elements(rPr)) {
    const value = node.attrs["w:val"];
    switch (node.name) {
      case "w:b": out.bold = on(node); break;
      case "w:i": out.italic = on(node); break;
      case "w:strike": case "w:dstrike": out.strike = on(node); break;
      case "w:u": out.underline = value !== undefined && value !== "none"; break;
      case "w:caps": out.caps = on(node); break;
      case "w:smallCaps": out.caps = out.caps ?? on(node); break;
      case "w:vanish": out.hidden = on(node); break;
      case "w:sz": if (num(value)) out.size = num(value) / 2; break;
      case "w:color": if (value && value !== "auto") out.color = value.toUpperCase(); break;
      case "w:highlight": if (HIGHLIGHT[value]) out.bg = HIGHLIGHT[value]; break;
      case "w:shd": if (node.attrs["w:fill"] && node.attrs["w:fill"] !== "auto") out.bg = node.attrs["w:fill"].toUpperCase(); break;
      case "w:vertAlign": if (value === "superscript") out.sup = true; else if (value === "subscript") out.sub = true; break;
      case "w:rFonts": {
        const f = family(node.attrs["w:ascii"] ?? node.attrs["w:hAnsi"]);
        if (f) out.family = f;
        break;
      }
    }
  }
  return out;
}

/** The paragraph properties a `w:pPr` sets. */
function paraProps(pPr) {
  const out = {};
  if (!pPr) return out;
  for (const node of elements(pPr)) {
    const a = node.attrs;
    switch (node.name) {
      case "w:pStyle": out.style = a["w:val"]; break;
      case "w:jc": out.align = { center: "center", right: "right", end: "right", both: "justify", distribute: "justify" }[a["w:val"]] ?? "left"; break;
      case "w:ind":
        if (a["w:left"] !== undefined || a["w:start"] !== undefined) out.left = twips(a["w:left"] ?? a["w:start"]);
        if (a["w:firstLine"] !== undefined) out.first = twips(a["w:firstLine"]);
        if (a["w:hanging"] !== undefined) out.first = -twips(a["w:hanging"]);
        break;
      case "w:spacing":
        if (a["w:before"] !== undefined) out.before = twips(a["w:before"]);
        if (a["w:after"] !== undefined) out.after = twips(a["w:after"]);
        if (a["w:line"] !== undefined) {
          out.line = num(a["w:line"]);
          out.lineRule = a["w:lineRule"] ?? "auto";
        }
        break;
      case "w:numPr": {
        const id = element(node, "w:numId")?.attrs["w:val"];
        const level = element(node, "w:ilvl")?.attrs["w:val"];
        out.numId = id;
        out.level = num(level) ?? 0;
        break;
      }
      case "w:keepNext": out.keepNext = on(node); break;
      case "w:pageBreakBefore": out.pageBreakBefore = on(node); break;
      case "w:outlineLvl": out.outline = num(a["w:val"]); break;
      case "w:shd": if (a["w:fill"] && a["w:fill"] !== "auto") out.shade = a["w:fill"].toUpperCase(); break;
    }
  }
  return out;
}

export async function docxToDoc(bytes, { title } = {}) {
  const pkg = readPackage(bytes, (name) => /^word\/(document|styles|numbering)\.xml$|^word\/_rels\/document\.xml\.rels$|^word\/media\//.test(name));
  const documentXml = pkg.text("word/document.xml");
  if (!documentXml) throw new Error("This is not a Word document.");
  const body = element(parseXml(documentXml), "w:body");

  // Where each picture and link goes.
  const rels = new Map();
  const relsXml = pkg.text("word/_rels/document.xml.rels");
  if (relsXml) {
    for (const rel of elements(parseXml(relsXml), "Relationship")) {
      rels.set(rel.attrs.Id, { target: rel.attrs.Target, external: rel.attrs.TargetMode === "External" });
    }
  }

  // Styles: each one's own properties, which the ones it is based on fill in.
  const styles = new Map();
  let defaults = { run: {}, para: {} };
  const stylesXml = pkg.text("word/styles.xml");
  if (stylesXml) {
    const root = parseXml(stylesXml);
    const docDefaults = element(root, "w:docDefaults");
    if (docDefaults) {
      defaults = {
        run: runProps(element(element(docDefaults, "w:rPrDefault"), "w:rPr")),
        para: paraProps(element(element(docDefaults, "w:pPrDefault"), "w:pPr")),
      };
    }
    for (const style of elements(root, "w:style")) {
      styles.set(style.attrs["w:styleId"], {
        name: element(style, "w:name")?.attrs["w:val"] ?? "",
        basedOn: element(style, "w:basedOn")?.attrs["w:val"],
        type: style.attrs["w:type"],
        run: runProps(element(style, "w:rPr")),
        para: paraProps(element(style, "w:pPr")),
      });
    }
  }
  const chain = (id) => {
    const list = [];
    for (let guard = 0; id && styles.has(id) && guard < 20; guard++) {
      list.unshift(styles.get(id));
      id = styles.get(id).basedOn;
    }
    return list;
  };
  const styleRun = (id) => Object.assign({}, defaults.run, ...chain(id).map((s) => s.run));
  // A character style sets only what it names; the document defaults are not applied again.
  const charRun = (id) => Object.assign({}, ...chain(id).map((s) => s.run));
  const stylePara = (id) => Object.assign({}, defaults.para, ...chain(id).map((s) => s.para));

  // Numbering: the look of each list level.
  const levels = new Map();
  const nums = new Map();
  const numberingXml = pkg.text("word/numbering.xml");
  if (numberingXml) {
    const root = parseXml(numberingXml);
    for (const abstract of elements(root, "w:abstractNum")) {
      const map = new Map();
      for (const level of elements(abstract, "w:lvl")) {
        const pPr = element(level, "w:pPr");
        map.set(Number(level.attrs["w:ilvl"]), {
          format: element(level, "w:numFmt")?.attrs["w:val"] ?? "decimal",
          text: element(level, "w:lvlText")?.attrs["w:val"] ?? "",
          start: num(element(level, "w:start")?.attrs["w:val"]) ?? 1,
          ...paraProps(pPr),
        });
      }
      levels.set(abstract.attrs["w:abstractNumId"], map);
    }
    for (const n of elements(root, "w:num")) nums.set(n.attrs["w:numId"], element(n, "w:abstractNumId")?.attrs["w:val"]);
  }
  const counters = new Map();
  const markerFor = (numId, level) => {
    const map = levels.get(nums.get(numId));
    const def = map?.get(level);
    if (!def) return null;
    const state = counters.get(numId) ?? [];
    state[level] = state[level] === undefined ? def.start : state[level] + 1;
    for (let deeper = level + 1; deeper < 9; deeper++) state[deeper] = undefined;
    counters.set(numId, state);
    if (def.format === "bullet" || def.format === "none") {
      return { text: def.format === "none" ? "" : level % 2 === 1 ? "\u2013" : "\u2022", def };
    }
    const text = def.text.replace(/%(\d)/g, (_, n) => {
      const at = Number(n) - 1;
      const lvl = map.get(at);
      return formatNumber(state[at] ?? lvl?.start ?? 1, lvl?.format ?? def.format);
    });
    return { text, def };
  };

  const notes = [];
  const blocks = [];
  let page = null;

  function paragraphBlocks(p, out, inCell) {
    const direct = paraProps(element(p, "w:pPr"));
    const style = stylePara(direct.style);
    const merged = { ...style, ...direct };
    const styleInfo = styles.get(direct.style);
    const styleName = styleInfo?.name ?? "";
    const base = Object.assign({}, styleRun(direct.style));
    const headingMatch = /^heading\s*(\d)/i.exec(styleName);
    const heading = headingMatch ? Number(headingMatch[1]) : /^title$/i.test(styleName) ? 1 : undefined;

    const runs = [];
    const pictures = [];
    let pageBreaks = [];

    const addText = (text, props, link) => {
      if (text === "") return;
      runs.push({ text, ...props, ...(link ? { link } : {}) });
    };

    function readRun(r, link) {
      const rPr = element(r, "w:rPr");
      const rStyle = element(rPr, "w:rStyle")?.attrs["w:val"];
      const resolved = { ...base, ...(rStyle ? charRun(rStyle) : {}), ...runProps(rPr) };
      if (resolved.hidden) return;
      const { hidden, ...keep } = resolved;
      for (const child of r.children) {
        if (typeof child === "string") continue;
        switch (child.name) {
          case "w:t": addText(child.children.join(""), keep, link); break;
          case "w:tab": runs.push({ text: "\t", tab: true, ...keep }); break;
          case "w:br":
            if (child.attrs["w:type"] === "page") pageBreaks.push(runs.length);
            else runs.push({ br: true });
            break;
          case "w:cr": runs.push({ br: true }); break;
          case "w:noBreakHyphen": addText("-", keep, link); break;
          case "w:drawing": case "mc:AlternateContent": drawings(child); break;
        }
      }
    }
    function drawings(node) {
      const choice = node.name === "mc:AlternateContent" ? element(node, "mc:Choice") ?? element(node, "mc:Fallback") : node;
      if (!choice) return;
      const find = (n, name) => {
        for (const c of elements(n)) {
          if (c.name === name) return c;
          const inner = find(c, name);
          if (inner) return inner;
        }
        return null;
      };
      const blip = find(choice, "a:blip");
      const extent = find(choice, "wp:extent");
      const id = blip?.attrs["r:embed"];
      const rel = id && rels.get(id);
      if (!rel) return;
      const path = resolvePath("word/document.xml", rel.target);
      const data = pkg.bytes(path);
      if (!data) return;
      pictures.push({
        type: "image",
        data,
        mime: mimeOf(path),
        ...(extent ? { width: Number(extent.attrs.cx) / 12700, height: Number(extent.attrs.cy) / 12700 } : {}),
      });
    }

    function readInline(node, link) {
      for (const child of node.children) {
        if (typeof child === "string") continue;
        switch (child.name) {
          case "w:r": readRun(child, link); break;
          case "w:hyperlink": {
            const rel = rels.get(child.attrs["r:id"]);
            readInline(child, rel?.external ? rel.target : link);
            break;
          }
          case "w:ins": case "w:smartTag": case "w:sdt": case "w:sdtContent": case "w:fldSimple": case "w:customXml":
            readInline(child, link);
            break;
          case "mc:AlternateContent": drawings(child); break;
        }
      }
    }
    readInline(p, null);

    // Numbering gives the paragraph a marker and its indent.
    let marker;
    let indentLeft = merged.left;
    let indentFirst = merged.first;
    if (merged.numId && merged.numId !== "0") {
      const made = markerFor(merged.numId, merged.level ?? 0);
      if (made && made.text) {
        marker = made.text;
        if (direct.left === undefined) indentLeft = made.def.left ?? 18 * ((merged.level ?? 0) + 1);
        if (direct.first === undefined) indentFirst = made.def.first ?? -14;
      }
    }

    const size = merged.size ?? base.size ?? 11;
    const rule = merged.lineRule;
    let lineHeight;
    if (merged.line) {
      if (rule === "auto") lineHeight = Math.min(Math.max(merged.line / 240, 0.8), 3);
      else lineHeight = Math.min(Math.max(merged.line / 20 / (size * 1.2), 0.8), 3);
    }
    const effectiveHeading = heading ?? (merged.outline !== undefined && merged.outline < 6 ? merged.outline + 1 : undefined);
    const block = {
      type: "p",
      runs: mergeRuns(runs),
      size: base.size ?? 11,
      ...(base.family ? { family: base.family } : {}),
      ...(base.bold ? { bold: true } : {}),
      ...(base.italic ? { italic: true } : {}),
      ...(base.color ? { color: base.color } : {}),
      align: merged.align ?? "left",
      indentLeft: Math.max(indentLeft ?? 0, 0),
      indentFirst: indentFirst ?? 0,
      before: merged.before ?? 0,
      after: merged.after ?? 0,
      ...(lineHeight ? { lineHeight } : {}),
      ...(marker ? { marker } : {}),
      ...(effectiveHeading ? { heading: effectiveHeading, keepNext: true } : {}),
      ...(merged.keepNext ? { keepNext: true } : {}),
      ...(merged.pageBreakBefore ? { pageBreakBefore: true } : {}),
      ...(merged.shade ? { shade: merged.shade } : {}),
    };
    if (effectiveHeading && !base.size) block.size = HEADING_SIZES[Math.min(effectiveHeading, 6)];

    const hasText = block.runs.some((run) => run.br || (run.text ?? "").trim() !== "");
    // A picture on its own line does not also leave an empty line.
    if (hasText || (!pictures.length && !pageBreaks.length)) {
      if (!pageBreaks.length) out.push(block);
      else {
        // The page break falls inside the paragraph: the text before it, a new page, the text after it.
        const at = pageBreaks[0];
        if (at > 0) out.push({ ...block, runs: block.runs.slice(0, at) });
        out.push({ type: "pagebreak" });
        out.push({ ...block, runs: block.runs.slice(at), before: 0, marker: undefined, indentFirst: 0 });
      }
    } else if (pageBreaks.length) out.push({ type: "pagebreak" });
    for (const picture of pictures) out.push({ ...picture, align: block.align });
    if (!inCell && element(element(p, "w:pPr"), "w:sectPr")) {
      const type = element(element(element(p, "w:pPr"), "w:sectPr"), "w:type")?.attrs["w:val"];
      if (type !== "continuous") out.push({ type: "pagebreak" });
    }
  }

  function tableBlock(tbl, out) {
    const tblPr = element(tbl, "w:tblPr");
    const borders = element(tblPr, "w:tblBorders");
    const styleId = element(tblPr, "w:tblStyle")?.attrs["w:val"];
    const styleName = styles.get(styleId)?.name ?? "";
    let hasBorders = false;
    if (borders) hasBorders = elements(borders).some((b) => !["nil", "none"].includes(b.attrs["w:val"]));
    else hasBorders = /grid|light|medium|dark|colorful|list/i.test(styleName) && !/^table\s*normal/i.test(styleName);
    const grid = elements(element(tbl, "w:tblGrid"), "w:gridCol").map((col) => twips(col.attrs["w:w"]));
    const rows = [];
    let headerRows = 0;
    for (const tr of elements(tbl, "w:tr")) {
      const cells = [];
      const trPr = element(tr, "w:trPr");
      const isHeader = Boolean(element(trPr, "w:tblHeader"));
      for (const tc of elements(tr, "w:tc")) {
        const tcPr = element(tc, "w:tcPr");
        const cellBlocks = [];
        contentBlocks(tc, cellBlocks, true);
        const fill = element(tcPr, "w:shd")?.attrs["w:fill"];
        cells.push({
          blocks: cellBlocks,
          span: num(element(tcPr, "w:gridSpan")?.attrs["w:val"]) ?? 1,
          ...(fill && fill !== "auto" ? { shade: fill.toUpperCase() } : {}),
        });
      }
      rows.push({ cells });
      if (isHeader && headerRows === rows.length - 1) headerRows++;
    }
    out.push({ type: "table", rows, widths: grid.length && grid.every(Boolean) ? grid : undefined, borders: hasBorders, headerRows });
    // A table is followed by a little room, as the next paragraph would not make any.
  }

  function contentBlocks(parent, out, inCell = false) {
    for (const child of parent.children) {
      if (typeof child === "string") continue;
      switch (child.name) {
        case "w:p": paragraphBlocks(child, out, inCell); break;
        case "w:tbl": tableBlock(child, out); break;
        case "w:sdt": {
          const content = element(child, "w:sdtContent");
          if (content) contentBlocks(content, out, inCell);
          break;
        }
        case "w:sectPr":
          if (!inCell) page = pageOf(child) ?? page;
          break;
      }
    }
  }

  contentBlocks(body, blocks);
  // A page break at the very end would leave an empty page.
  while (blocks.length && blocks[blocks.length - 1].type === "pagebreak") blocks.pop();
  return { blocks, page: page ?? undefined, title, notes, defaultSize: defaults.run.size ?? 11 };
}

function pageOf(sectPr) {
  const size = element(sectPr, "w:pgSz");
  const margin = element(sectPr, "w:pgMar");
  if (!size) return null;
  const page = { width: twips(size.attrs["w:w"]), height: twips(size.attrs["w:h"]) };
  if (!(page.width > 100 && page.height > 100)) return null;
  if (margin) {
    const m = (name, fallback) => Math.min(Math.max(twips(margin.attrs[name]) ?? fallback, 18), Math.min(page.width, page.height) / 3);
    Object.assign(page, { top: m("w:top", 56.7), right: m("w:right", 56.7), bottom: m("w:bottom", 56.7), left: m("w:left", 56.7) });
  }
  return page;
}

/** Neighbouring runs that look the same become one. */
export function mergeRuns(runs) {
  const out = [];
  for (const run of runs) {
    const last = out[out.length - 1];
    if (last && !run.br && !last.br && !run.tab && !last.tab && sameLook(last, run)) last.text += run.text;
    else out.push({ ...run });
  }
  return out;
}
const LOOK = ["bold", "italic", "underline", "strike", "size", "color", "family", "bg", "link", "sup", "sub", "caps"];
const sameLook = (a, b) => LOOK.every((key) => a[key] === b[key]);
